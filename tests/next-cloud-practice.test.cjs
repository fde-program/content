"use strict";
// Cloud and certifications, and the Resources menu that opens it. Real page scripts on the real page.
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { openPage, openThrough, readRepo, ROOT } = require("./support/page-model.cjs");

const DATA = JSON.parse(readRepo("docs/research/certifications/cloud-practices.json"));
const MENU = ["data.js", "pages.js", "shell.js", "learner.js", "open-weeks.js", "topnav.js"];
const RUN = [...MENU, "reading.js", "cloud.js"];
const words = (n) => n.textContent.replace(/\s+/g, " ").trim();
const plain = (s) => s.replace(/`/g, "").replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
const text = (n) => plain(words(n));
const SHELL = "fde-d:v1";

async function open({ page = "certifications.html", run = RUN, role = "learner", hash = "", search = "", cloud, days, lesson, week, width, files } = {}) {
  const stored = {};
  if (cloud) stored.fde_cloud_path = cloud;
  if (days || lesson) stored[SHELL] = JSON.stringify({ days: days || {}, lesson: lesson || {} });
  const p = await openPage("next/" + page, { run, identity: role && { role, name: "Avery Example", code: "SYNTHETIC" }, hash, search, stored, width, files });
  p.$ = (q) => p.doc.querySelector(q);
  p.$$ = (q) => [...p.doc.querySelectorAll(q)];
  p.week = async (w) => {
    p.window.FDE_WORK = { week: w };
    p.doc.dispatchEvent(new p.window.CustomEvent("fde-work-known"));
    await p.settle();
  };
  if (week) await p.week(week);
  p.go = async (h) => { await p.goToHash(h); await p.settle(); };
  p.view = () => { const on = p.$$(".cc-view[data-on]"); assert.equal(on.length, 1, "one view at a time"); return on[0]; };
  p.practice = () => { const on = p.$$(".cc-practice[data-on]"); assert.equal(on.length, 1, "one practice at a time"); return on[0]; };
  p.side = () => { const on = [...p.practice().querySelectorAll(".cc-side[data-on]")]; assert.equal(on.length, 1, "one question at a time"); return on[0]; };
  p.pick = (letter) => { const input = p.side().querySelector(`input[value="${letter}"]`); input.checked = true; input.dispatch("change"); };
  p.check = async (letter) => { p.pick(letter); p.side().querySelector("form").dispatch("submit"); await p.settle(); };
  p.menu = (where = "tn-res") => p.doc.getElementById(where).querySelector(".nm-cloud");
  p.switchTo = async (c) => {
    const input = p.$(`[data-cloud-switch] input[value="${c}"]`);
    Object.assign(input, { name: "cloud", checked: true });
    input.dispatch("change");
    await p.settle();
  };
  p.progress = async (days) => {
    p.window.FDE.set("days", days);
    p.doc.dispatchEvent(new p.window.CustomEvent("fde-learner-progress"));
    await p.settle();
  };
  p.green = () => p.$$(".cc-bar i[data-started]").map((i) => i.getAttribute("data-objective"));
  return p;
}
const saved = (p) => { const s = p.window.localStorage, out = {}; for (let i = 0; i < s.length; i++) out[s.key(i)] = s.getItem(s.key(i)); return out; };

test("AC-CLOUD-MENU: this week's practice is one press away, then three groups; Persona communications left and its page stays", async () => {
  const p = await open({ page: "index.html", run: MENU, cloud: "aws", week: 3 });
  const menu = p.doc.getElementById("tn-res"), block = p.menu();
  assert.ok(menu.querySelector("*") === block, "the practice comes first");
  assert.equal(words(block.querySelector("b")), "Find the step that froze intake");
  assert.deepEqual([...block.querySelectorAll("a")].map((a) => [words(a), a.getAttribute("href")]),
    [["Open this week", "certifications.html#this-week"], ["Your AWS exam and all five weeks", "certifications.html"]]);
  const groups = [...menu.querySelectorAll(".nm-col")].map((c) => [words(c.querySelector("h3")), [...c.querySelectorAll("a b")].map(words)]);
  const want = [["With your client", ["Delivery", "Alternatives"]], ["Interview prep", ["Simulated practice", "Coding prep"]], ["Think", ["Mindset atlas"]]];
  assert.deepEqual(groups, want);
  assert.equal(menu.querySelector(".nm-all"), null, "nothing under the groups");
  const sheet = p.doc.getElementById("tn-sheet").querySelector('details[data-sec="res"] .grp');
  assert.ok(sheet.querySelector("*") === sheet.querySelector(".nm-cloud"), "the phone's menu starts with it too");
  assert.deepEqual([...sheet.childNodes].filter((n) => /^(H3|A)$/.test(n.tagName)).map(words), want.flat(2), "same groups, same order on a phone");
  assert.ok(!menu.innerHTML.includes("persona-communications"), "out of the menu");
});

test("AC-CLOUD-MENU: with no open week known it still opens the page, says which week, and never calls it this week", async () => {
  const p = await open({ page: "index.html", run: MENU, files: openThrough(4) });
  const vague = () => {
    const [start, exam] = [...p.menu().querySelectorAll("a")], w = /Week ([1-5]) lessons, then this practice/.exec(words(p.menu()));
    assert.ok(w, words(p.menu()));
    assert.equal(start.getAttribute("href"), "certifications.html#this-week");
    assert.equal(words(p.menu().querySelector("b")), DATA.practices[w[1] - 1].title, "the week it names is the practice it names");
    // The claim lives in the line that names the week; the button only names the tab it opens.
    assert.doesNotMatch(words(p.menu().querySelector("p")), /this week/i);
    assert.equal(exam.getAttribute("href"), "certifications.html");
  };
  vague();
  await p.week(7);
  vague();
  await p.week(5);
  vague();
  await p.week(2);
  assert.equal(words(p.menu().querySelector("b")), "Find the right page the first time", "it fills in when the week arrives");
});

test("AC-CLOUD-MENU: every title in the menu is that week's own, and the exam line follows the saved cloud", async () => {
  for (const [cloud, line] of [["aws", "Your AWS exam and all five weeks"], ["gcp", "Your Google Cloud exam and all five weeks"], ["both", "Your two exams and all five weeks"], [undefined, "Your exam and all five weeks"]]) {
    const p = await open({ page: "index.html", run: MENU, cloud });
    p.window.FDE_weekOpen = () => true;
    for (const d of DATA.practices) {
      await p.week(d.week);
      assert.equal(words(p.menu().querySelector("b")), d.title);
      assert.equal(words(p.menu("tn-sheet").querySelector("b")), d.title);
    }
    assert.equal(words(p.menu().querySelectorAll("a")[1]), line);
  }
});

test("AC-CLOUD-MENU: a link you are on keeps focus when the week arrives and the block is drawn again", async () => {
  const p = await open({ page: "index.html", run: MENU, cloud: "aws" });
  p.window.FDE_topnav.open("res");
  for (const at of [0, 1]) {
    const old = p.menu().querySelectorAll("a")[at];
    old.focus();
    await p.week(at + 2);
    const now = p.menu().querySelectorAll("a")[at];
    assert.ok(old !== now, "it was drawn again");
    assert.ok(p.doc.activeElement === now, "link " + at + " still has focus");
    assert.equal(p.doc.getElementById("tn-res").hidden, false, "and the menu stays open");
  }
});

test("AC-CLOUD-MENU: an open menu ends inside the window and scrolls, also after the window changes", async () => {
  const p = await open({ page: "index.html", run: MENU });
  for (const key of ["res", "client"]) {
    const panel = p.doc.getElementById("tn-" + key);
    panel.getBoundingClientRect = () => ({ top: 48, left: 0, right: 0, bottom: 0, width: 0, height: 0 });
    p.window.innerHeight = 360;
    p.window.FDE_topnav.open(key);
    assert.equal(panel.style.maxHeight, "304px", key + " under a 48px bar in a 360px window, with 8px to spare");
    p.window.innerHeight = 900;
    p.window.dispatchEvent(new p.window.CustomEvent("resize"));
    assert.equal(panel.style.maxHeight, "844px", key + " follows the window");
  }
  const css = readRepo("next/topnav.css");
  for (const rule of [/\.nav-menu \{[^}]*\}/, /\.nm-sheet:not\(\[hidden\]\) \{[^}]*\}/]) {
    assert.match(css.match(rule)[0], /overflow(-y)?: auto;/);
    assert.match(css.match(rule)[0], /overscroll-behavior: contain;/, "scrolling it never moves the page");
  }
  assert.match(css, /html:has\(\.nav-menu:not\(\[hidden\]\), \.nm-sheet:not\(\[hidden\]\)\) \{ scroll-padding-block: 0; \}/, "nor does Tab");
});

test("AC-CLOUD-MENU: Ask calls the page by the menu's name, whichever practice is open", async () => {
  for (const hash of ["", "#practice-w3"]) {
    const p = await open({ run: [...RUN, "ask-context.js", "ask.js"], hash });
    assert.equal(words(p.$(".ask-on")), "On this page: Cloud and certifications");
  }
  assert.doesNotMatch(readRepo("next/ask-context.js"), /Cloud paths and certifications/);
});

test("AC-CLOUD-PRACTICE: the client's question comes first, one question at a time, with nothing to press before a pick", async () => {
  const p = await open({ hash: "#practice-w3", cloud: "aws" });
  assert.equal(words(p.$("#cc-title")), "Find the step that froze intake");
  assert.equal(p.doc.title, "Find the step that froze intake | FDE program");
  assert.match(words(p.practice().querySelector(".cc-main[data-on]")), /^“Nobody could register a claim for 20 minutes\. What happened, and will it happen again\?” ?Dana Whitfield, claims operations/);
  assert.equal(words(p.side().querySelector("h3")), "Which step held everything up?");
  assert.equal(p.side().querySelector("button[type=submit]").disabled, true);
  assert.equal(p.practice().hasAttribute("data-asked"), false, "the picture doesn't give the answer away");
  p.pick("A");
  assert.equal(p.side().querySelector("button[type=submit]").disabled, false);
  assert.equal(p.side().querySelector("form").hasAttribute("data-checked"), false, "a pick alone checks nothing");
});

test("AC-CLOUD-PRACTICE: nothing marks or names the answer before it is checked", async () => {
  const p = await open({ role: "trainer", cloud: "both" });
  for (const d of DATA.practices) for (const [step, q] of [["ask", d.ask], ["aws", d.aws], ["google", d.gcp]]) {
    const side = p.doc.getElementById(`practice-w${d.week}-${step}`), form = side.querySelector("form"), kids = [...side.childNodes].filter((n) => n.tagName);
    const before = kids.slice(1, kids.indexOf(form)).map(text);
    const extra = d.week === 3 && step !== "ask" ? ["10 seconds is a made-up number."] : [];
    assert.deepEqual(before, [...(q.stem ? [plain(q.stem)] : []), ...extra], side.id + ": only the question comes before the choices");
    assert.equal(side.querySelector(".cc-ans").open, false);
  }
  assert.deepEqual(DATA.practices.map((d) => d.picture.note), [
    "Made-up claim and numbers.",
    "1st is best. The assistant only reads the first five results. Made-up searches and positions.",
    "Made-up steps and times, from ticket JV-141.",
    "Mail, cards and cars are covered up in each photo before step 3. Made-up list of steps.",
    "Made-up dates.",
  ]);
  const css = readRepo("next/cloud.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = [...css.matchAll(/([^{}]+)\{[^{}]*\}/g)].flatMap((m) => m[1].split(",")).map((s) => s.trim());
  const marks = selectors.filter((s) => /\[data-(hot|right|wrong)\]/.test(s));
  assert.ok(marks.length >= 5);
  for (const s of marks) assert.match(s, /^\[data-(asked|checked)\] /, s + " waits for the check");
  assert.match(css, /\.cc-ok \{ display: none;/);
  const hides = css.match(/([^{}]+)\{ display: none; \}/g).join("");
  for (const s of ["html.js form:not([data-checked]) .cc-ans", "html.js .cc-side:not([data-compared]) .cc-reply"]) assert.ok(hides.includes(s), s + " hides the answer until then");
});

test("AC-CLOUD-PRACTICE: a wrong pick says why, marks the right one with words, and the way on is named", async () => {
  const p = await open({ hash: "#practice-w3", cloud: "aws" });
  await p.check("A");
  const side = p.side();
  assert.equal(words(side.querySelector(".cc-picked")), "You picked A. It took 0.1 seconds.");
  assert.match(words(side.querySelector(".cc-ans")), /C is right\. It waited on the old coverage service with no time limit/);
  assert.equal(side.querySelector("[data-wrong]").querySelector("input").value, "A");
  assert.ok(p.practice().hasAttribute("data-asked"), "now the picture marks the step");
  const next = side.querySelector("[data-next]");
  assert.deepEqual([words(next), next.getAttribute("href")], ["Next: where you’d see it on AWS", "#practice-w3-cloud"]);
  await p.go(next.getAttribute("href"));
  assert.equal(p.side().id, "practice-w3-cloud");
  await p.go("#practice-w3");
  assert.ok(p.side().querySelector("form").hasAttribute("data-checked"), "going back keeps the answer on screen");
});

test("AC-CLOUD-PRACTICE: checking moves focus to the answer and settles it", async () => {
  const p = await open({ hash: "#practice-w3", cloud: "aws" });
  await p.check("A");
  const form = p.side().querySelector("form"), inputs = [...form.querySelectorAll("input")];
  assert.ok(p.doc.activeElement === form.querySelector(".cc-ans > div"), "focus is on the answer");
  assert.equal(form.querySelector(".cc-ans").open, true);
  assert.ok(inputs.every((i) => i.disabled), "no choice can change");
  inputs[0].checked = false;
  inputs[2].checked = true;
  form.dispatch("submit");
  assert.equal(words(form.querySelector(".cc-picked")), "You picked A. It took 0.1 seconds.");
  assert.equal(form.querySelectorAll("[data-wrong]").length, 1, "a second check changes nothing");
});

test("AC-CLOUD-PRACTICE: every question holds the approved answer, its reason and its objective", async () => {
  const p = await open({ role: "trainer", cloud: "both" });
  for (const d of DATA.practices) {
    for (const [step, q] of [["ask", d.ask], ["aws", d.aws], ["google", d.gcp]]) {
      await p.go(`#practice-w${d.week}-${step}`);
      const side = p.side();
      assert.equal(side.id, `practice-w${d.week}-${step}`);
      assert.deepEqual([...side.querySelectorAll(".cc-opt")].map(text), q.options.map((o, i) => "ABCD"[i] + plain(o)));
      await p.check(q.answer);
      assert.equal(side.querySelectorAll("[data-wrong]").length, 0);
      assert.equal(side.querySelector("[data-right]").querySelector("input").value, q.answer);
      assert.ok(text(side.querySelector(".cc-ans")).includes(q.answer + " is right. " + plain(q.right)), side.id);
      if (step !== "ask") {
        const cloud = step === "aws" ? "aws" : "gcp";
        assert.ok(p.doc.querySelector(`[data-objective="${cloud}-${q.objective}"]`), "its objective is on the map");
        assert.match(words(side.querySelector(".cc-ans")), /written for this program\. It isn’t from a real exam/);
      }
    }
  }
});

test("AC-CLOUD-PRACTICE: Week 3's picture says plainly that 20 minutes is the whole claim", async () => {
  const p = await open({ hash: "#practice-w3" });
  assert.equal(words(p.practice().querySelector(".cc-time figcaption")), "One claim took 20 minutes from start to finish");
  assert.deepEqual([...p.practice().querySelectorAll(".cc-time li")].map(words), ["1. Check sign-in0.1 s", "2. Save the draft0.3 s", "3. Check coverage20 min", "4. Store the claim0.4 s"]);
});

test("AC-CLOUD-PRACTICE: one cloud has four steps, Both has five, and the other cloud's address opens yours", async () => {
  const steps = (p) => [...p.practice().querySelectorAll(".cc-steps li")].filter((li) => { const c = li.getAttribute("data-col"), on = p.doc.documentElement.getAttribute("data-cloud"); return !c || on === "both" || on === c; }).length;
  const aws = await open({ hash: "#practice-w2-google", cloud: "aws" });
  assert.equal(aws.side().id, "practice-w2-aws");
  assert.equal(steps(aws), 4);
  const both = await open({ hash: "#practice-w2-google", cloud: "both" });
  assert.equal(both.side().id, "practice-w2-google");
  assert.equal(steps(both), 5);
  await both.go("#practice-w2-aws");
  await both.check("D");
  assert.equal(both.side().querySelector("[data-next]").getAttribute("href"), "#practice-w2-google");
});

test("AC-CLOUD-PRACTICE: switching cloud inside a practice swaps the question and every name in place", async () => {
  const p = await open({ hash: "#practice-w3-aws", cloud: "aws" });
  assert.equal(p.side().id, "practice-w3-aws");
  await p.switchTo("gcp");
  assert.equal(p.side().id, "practice-w3-google");
  assert.ok(p.practice().querySelectorAll("[data-cloud-word]").length > 0);
  for (const n of p.practice().querySelectorAll("[data-cloud-word]")) assert.equal(words(n), "Google Cloud");
  await p.go("#practice-w3-cloud");
  assert.equal(p.side().querySelector("[data-next]").getAttribute("href"), "#practice-w3-google");
  await p.switchTo("aws");
  assert.equal(p.side().id, "practice-w3-cloud", "a step both clouds share stays put");
  assert.equal(p.side().querySelector("[data-next]").getAttribute("href"), "#practice-w3-aws");
});

test("AC-CLOUD-PRACTICE: a reply is compared here and goes nowhere", async () => {
  const p = await open({ hash: "#practice-w1-tell" });
  const before = saved(p), calls = p.requests.length;
  p.side().querySelector("textarea").value = "A made-up reply";
  p.side().querySelector("[data-compare]").click();
  await p.settle();
  assert.ok(p.side().hasAttribute("data-compared"));
  assert.ok(p.doc.activeElement === p.side().querySelector(".cc-reply"), "focus is on the good reply");
  assert.ok(text(p.side().querySelector(".cc-reply")).includes(plain(DATA.practices[0].tell.example)));
  assert.deepEqual(saved(p), before);
  assert.equal(p.requests.length, calls);
});

test("AC-CLOUD-PRACTICE: a week that isn't open says so, and a trainer can preview it", async () => {
  const p = await open({ hash: "#practice-w5", files: openThrough(4) });
  await p.go("#practice-w4");
  await p.go("#practice-w5");
  assert.ok(p.practice().hasAttribute("data-closed"));
  assert.match(words(p.practice().querySelector(".cc-closed")), /^Opens with the week/);
  assert.equal(p.$$('.cc-weeks li[data-week="5"] a[href]').length, 0, "its card is no link");
  assert.deepEqual(p.$$(".cc-weeks .cc-state").map(words),
    ["0 of 2 AWS lessons done", "0 of 2 AWS lessons done", "0 of 5 AWS lessons done", "0 of 5 AWS lessons done", "Opens with the week"]);
  const t = await open({ hash: "#practice-w5", role: "trainer", files: openThrough(4) });
  assert.equal(t.practice().hasAttribute("data-closed"), false);
});

test("AC-CLOUD-PRACTICE: This week shows the learner's own week, and claims none until the service names it", async () => {
  const p = await open({ cloud: "gcp" });
  assert.ok(p.view().querySelector("#this-week"));
  assert.equal(p.$$(".cc-weeks [data-now]").length, 0);
  assert.doesNotMatch(words(p.$("#cc-lead")), /This week/i);
  await p.week(3);
  assert.equal(words(p.$("#cc-lead h3")), "Week 3 on Google Cloud");
  assert.equal(p.$("#cc-lead .cc-go").getAttribute("href"), "w03d1.html#cloud");
  assert.deepEqual(p.$$(".cc-weeks [data-now]").map((li) => li.getAttribute("data-week")), ["3"]);
  assert.match(words(p.$("#cc-lead .cc-then")), /Then practice: find the step that froze intake/);
  assert.doesNotMatch(words(p.$(".cc-weeks")), /\bDone\b|Not started/, "nothing claims a practice is done");
});

test("AC-CLOUD-PRACTICE: a learner whose week isn't open yet sees no week called now, on the page or in the menu", async () => {
  for (const role of ["learner", "trainer"]) {
    const p = await open({ cloud: "aws", role, files: openThrough(4) });
    const plainLead = p.$("#cc-lead").innerHTML;
    await p.week(4);
    assert.equal(p.$$(".cc-weeks [data-now]").length, 1);
    for (const w of [5, 7]) {
      await p.week(w);
      assert.equal(p.$$(".cc-weeks [data-now]").length, 0, `${role}, Week ${w}`);
      assert.doesNotMatch(words(p.$(".cc-weeks")), /, now/);
      assert.equal(p.$("#cc-lead").innerHTML, plainLead, "the lead is the plain one again");
      assert.match(words(p.menu()), /Week 4 lessons, then this practice/);
    }
    p.window.FDE_weekOpen = () => true;
    await p.week(5);
    assert.equal(words(p.$('.cc-weeks [data-now]')).slice(0, 11), "Week 5, now");
    assert.doesNotMatch(words(p.$(".cc-weeks")), /Opens with the week/);
    assert.equal(p.menu().querySelector("a").getAttribute("href"), "certifications.html#this-week");
  }
});

/* This week opens on the week's cloud lessons. The day rows read F.dayState for done and cloud.js's own lessonStarted
   for started, so a saved "not started" still beats a percentage another learner left in this browser. */
const W3 = ["The week's tech, and what a client changes", "Read tools you can trust", "Nothing is written without a person",
  "Remember the conversation, admit the gaps", "Show it works, then hand it in"];
const rows = (p) => p.$$("#cc-lead .cc-days li").map((li) => [words(li.querySelector(".cc-dayn")), text(li.querySelector(".cc-dayt")), words(li.querySelector(".state"))]);

test("AC-CERT-START-1: This week names the week and the cloud, then one row per day with a cloud part and what the learner has done", async () => {
  const p = await open({ cloud: "aws", week: 3, days: { w03d1: "done", w03d2: "in-progress" } });
  assert.equal(words(p.$("#cc-lead h3")), "Week 3 on AWS");
  assert.equal(words(p.$("#cc-lead h3 + p")), "Each lesson opens at its AWS part.");
  assert.deepEqual(rows(p), W3.map((t, i) => ["Day " + (i + 1), t, ["Done", "Started", "Not started", "Not started", "Not started"][i]]));
  assert.deepEqual(p.$$("#cc-lead .cc-days .state").map((n) => n.getAttribute("data-state")),
    ["done", "in-progress", "not-started", "not-started", "not-started"], "the state is in the words and in the attribute");
  await p.switchTo("gcp");
  assert.equal(words(p.$("#cc-lead h3")), "Week 3 on Google Cloud");
  assert.equal(words(p.$("#cc-lead h3 + p")), "Each lesson opens at its Google Cloud part.");
  await p.switchTo("both");
  assert.equal(words(p.$("#cc-lead h3")), "Week 3 on both clouds");
  assert.equal(text(p.$("#cc-lead h3 + p")), "Each lesson opens at both clouds' parts.");
  // Week 1 has two days with a cloud part, Week 3 has five: the card lists the week's own, never five every time.
  const one = await open({ cloud: "aws", week: 1 });
  assert.deepEqual(rows(one).map((r) => r[0]), ["Day 2", "Day 4"]);
});

test("AC-CERT-START-2: the one solid button opens the first lesson not done at its cloud part, and the practice once they all are", async () => {
  const fresh = await open({ cloud: "aws", week: 3 });
  const solid = (q) => q.$$("#cc-lead .cc-go");
  assert.deepEqual(solid(fresh).map((a) => [words(a), a.getAttribute("href")]), [["Start Day 1", "w03d1.html#cloud"]]);
  const going = await open({ cloud: "aws", week: 3, days: { w03d1: "done", w03d2: "in-progress" } });
  assert.deepEqual(solid(going).map((a) => [words(a), a.getAttribute("href")]), [["Continue Day 2", "w03d2.html#cloud"]]);
  assert.equal(going.$(".cc-dayt[data-next]").textContent, "Read tools you can trust", "the row the button points at is the one marked");
  const skipped = await open({ cloud: "aws", week: 3, days: { w03d1: "done", w03d2: "done", w03d4: "done" } });
  assert.deepEqual(solid(skipped).map((a) => words(a)), ["Start Day 3"], "the first one not done, not the last one touched");
  const done = await open({ cloud: "aws", week: 3, days: Object.fromEntries(W3.map((_, i) => ["w03d" + (i + 1), "done"])) });
  assert.deepEqual(solid(done).map((a) => [words(a), a.getAttribute("href")]), [["Practice questions", "#practice-w3"]], "nothing left but the practice");
  assert.equal(done.$$("#cc-lead .cc-days .state[data-state=done]").length, 5);
  // #cloud is the day's cloud part, and every lesson the card can send a learner to carries it.
  for (const [id] of DATA.lessons.filter(([id]) => +id.slice(1, 3) <= 5)) {
    assert.match(readRepo("next/" + id + ".html"), /<div class="cloudpath" id="cloud">/, id);
  }
});

test("AC-CERT-START-3: under the lessons, the week's practice with its real question count and a quiet way in", async () => {
  const p = await open({ cloud: "aws", week: 3, days: { w03d1: "done" } });
  const then = p.$("#cc-lead .cc-then");
  assert.equal(words(then.querySelector("h4")), "Then practice: find the step that froze intake");
  assert.equal(words(then.querySelector("p")), "Four questions, about 15 minutes. No cloud account needed.");
  const go = then.querySelector("a");
  assert.deepEqual([words(go), go.getAttribute("href"), go.classList.contains("cc-go")], ["Practice questions", "#practice-w3", false], "quiet while a lesson is left");
  assert.equal(p.$$("#cc-lead .cc-go").length, 1, "one solid button on the card");
  await p.switchTo("both");
  assert.equal(words(p.$("#cc-lead .cc-then p")), "Five questions, about 15 minutes. No cloud account needed.", "Both adds the other cloud's question");
  await p.go("#practice-w3");
  assert.equal(p.practice().getAttribute("id"), "practice-w3", "the quiet button's address still opens the questions");
});

test("AC-CERT-START-4: each week card counts its own cloud lessons done and draws them; a week not open says so and offers no way in", async () => {
  const p = await open({ cloud: "aws", week: 3, days: { w01d2: "done", w01d4: "done", w03d1: "done", w03d2: "in-progress" }, files: openThrough(4) });
  assert.deepEqual(p.$$(".cc-weeks .cc-state").map(words),
    ["All 2 AWS lessons done", "0 of 2 AWS lessons done", "1 of 5 AWS lessons done", "0 of 5 AWS lessons done", "Opens with the week"]);
  assert.deepEqual(p.$$(".cc-weeks li").map((li) => li.querySelectorAll(".cc-bar i").length), [2, 2, 5, 5, 0], "real counts: a week with fewer cloud lessons draws fewer");
  assert.deepEqual(p.$$('.cc-weeks li[data-week="3"] .cc-bar i').map((i) => i.hasAttribute("data-done")), [true, false, false, false, false]);
  assert.equal(p.$$('.cc-weeks li[data-week="5"] a[href]').length, 0, "a week that isn't open is no link");
  await p.switchTo("gcp");
  assert.equal(words(p.$('.cc-weeks li[data-week="1"] .cc-state')), "All 2 Google Cloud lessons done");
  await p.switchTo("both");
  assert.equal(words(p.$('.cc-weeks li[data-week="1"] .cc-state')), "All 2 cloud lessons done");
});

test("AC-CERT-START-5: signed out, with no week yet, or with the week never read, nothing on This week is called Not started", async () => {
  const out = await open({ cloud: "aws", role: null, week: 3, days: { w03d1: "done" } });
  assert.equal(out.$("#cc-lead .cc-days"), null, "signed out, no day rows");
  assert.doesNotMatch(words(out.$("#this-week")), /\bDone\b|Not started|lessons done/);
  assert.equal(out.$(".cc-signin").hidden, false, "it says to sign in instead");
  /* The week comes from the service; until it answers, and if it never does, the lead names no week and lists no day.
     Saved progress is this browser's own, so the week cards still count it. */
  const waiting = await open({ cloud: "aws", days: { w03d1: "done" } });
  assert.equal(waiting.$("#cc-lead .cc-days"), null);
  assert.equal(words(waiting.$("#cc-lead h3")), "A short cloud practice each week");
  assert.doesNotMatch(words(waiting.$("#cc-lead")), /\bDone\b|Not started|Week 3/);
  assert.equal(words(waiting.$('.cc-weeks li[data-week="3"] .cc-state')), "1 of 5 AWS lessons done");
  assert.equal(waiting.$$(".cc-weeks [data-now]").length, 0, "no week is called now");
});

test("AC-CERT-START-6: This week only reads saved progress; the switch, the tabs and a practice leave it byte for byte", async () => {
  const days = { w03d1: "done", w03d2: "in-progress" };
  const p = await open({ cloud: "aws", week: 3, days });
  // The cloud switch writes its own pick (AC-CLOUD-KEEP); what the day rows read is days and lesson, and those stand.
  const work = (q) => { const s = JSON.parse(saved(q)[SHELL]); return JSON.stringify([s.days, s.lesson]); };
  const before = work(p);
  assert.equal(JSON.parse(before)[0].w03d1, "done", "it is the saved progress being read");
  for (const c of ["gcp", "both", "aws"]) await p.switchTo(c);
  for (const h of ["#step-lessons", "#step-certs", "#practice-w3", "#this-week"]) await p.go(h);
  await p.progress(days);
  assert.equal(work(p), before, "not one byte of the saved progress changed");
  assert.deepEqual(Object.keys(saved(p)).sort(), ["fde-d:v1", "fde_cloud_path", "fde_identity", "fde_session"], "and no new key of its own");
});

// Each row of the exam map: its lessons, then what Google's exam covers that they don't. Weeks 3 and 4 follow the
// lessons' own "Your cloud cert" parts, which the next test reads.
const MAP = {
  "aws-1.1": ["w01d3 w04d1"], "aws-1.2": ["w01d1 w01d2 w02d2"], "aws-1.3": ["w02d1 w05d2"], "aws-1.4": ["w02d2 w02d5"], "aws-1.5": ["w02d1 w02d2 w02d3 w05d1 w05d3"], "aws-1.6": ["w01d3 w01d4"],
  "aws-2.1": ["w03d1 w04d2 w05d4"], "aws-2.2": ["w01d2 w10d1"], "aws-2.3": ["w06d1 w06d4"], "aws-2.4": ["w01d2 w01d5"], "aws-2.5": ["w01d1"],
  "aws-3.1": ["w01d4 w03d2 w08d4 w09d4"], "aws-3.2": ["w03d4 w09d2 w09d3 w09d4"], "aws-3.3": ["w03d3 w09d3 w09d5"], "aws-3.4": ["w09d3 w09d5"],
  "aws-4.1": ["w01d4 w04d3 w08d1 w10d1"], "aws-4.2": ["w01d2"], "aws-4.3": ["w04d4 w08d1 w08d2"], "aws-5.1": ["w02d4 w03d5 w05d5 w08d4"], "aws-5.2": ["w02d4 w04d5 w08d3"],
  "gcp-1.1": ["w01d3", "Prompt templates are taught; Gemini Enterprise's low-code tools are not."],
  "gcp-1.2": ["w02d1", "Connecting data for retrieval is taught; Gemini Enterprise itself is not."],
  "gcp-2.1": ["w01d1 w01d5", "Antigravity, GKE and Cloud Workstations are not taught."],
  "gcp-2.2": ["w01d1", "Antigravity and Agents CLI are not taught."],
  "gcp-3.1": ["w01d2 w03d1 w04d2", "ADK and Agents CLI are not taught; the lessons use LangChain and LangGraph."],
  "gcp-3.2": ["w02d2 w02d3 w03d4 w05d1 w05d2"],
  "gcp-3.3": ["w04d1", "A2A is only mentioned, not taught."],
  "gcp-4.1": ["w02d4 w03d5 w04d5 w05d3 w05d5 w07d4 w08d4"],
  "gcp-4.2": ["w04d3 w08d1 w08d3", "Agent Runtime, Cloud Run and GKE are not compared."],
  "gcp-5.1": ["w03d3 w04d4 w09d2", "Principal Access Boundary, Agent Gateway and Agent Registry are not taught."],
  "gcp-5.2": ["w01d4 w03d2 w05d4 w09d3", "Guardrails and human review are taught on any cloud; Agent Gateway is not."],
};

test("AC-CLOUD-KEEP: every exam objective is there with its lessons and what they leave out", async () => {
  const p = await open({ cloud: "both" });
  /* A lesson that has a page in a week learners can't open yet is named, not linked: open-weeks.js says so in words,
     once per week and after the whole line, so naming several of that week's days never breaks the list. */
  const OPEN = JSON.parse(/FDE_OPEN_WEEKS = (\[[^\]]*\])/.exec(readRepo("next/open-weeks.js"))[1]);
  const shutWeek = (id) => (!OPEN.includes(+id.slice(1, 3)) && fs.existsSync(path.join(ROOT, "next", id + ".html")) ? +id.slice(1, 3) : 0);
  const naming = (ids) => {
    const said = [];
    for (const id of ids) { const w = shutWeek(id); if (w && !said.includes(w)) said.push(w); }
    const one = said.length === 1 && ids.filter((id) => shutWeek(id)).length === 1;
    return ids.map((id) => `Week ${+id.slice(1, 3)}, Day ${id.slice(4)}` + (one && shutWeek(id) ? `Week ${shutWeek(id)} opens soon` : ""))
      .join(", ") + (one ? "" : said.map((w) => `Week ${w} opens soon`).join(""));
  };
  const rows = p.$$(".rd-objs [data-lessons]").map((n) => {
    const li = n.closest("li"), gap = li.querySelector(".rd-obj-gap"), ids = n.getAttribute("data-lessons");
    assert.equal(words(li.querySelector(".rd-obj-l")), "Taught in " + naming(ids.split(" ")), "the links name the same lessons");
    return [n.getAttribute("data-objective"), gap ? [ids, text(gap)] : [ids]];
  });
  assert.deepEqual(Object.fromEntries(rows), MAP);
  assert.equal(rows.length, 31);
  assert.ok(p.$$('.rd-objs a[href="index.html#week-9"]').length > 0, "Weeks 6 to 10 stay reachable");
});

test("AC-CLOUD-KEEP: a lesson with a cloud cert part is on the map exactly where that part says", () => {
  const claimed = {}, touched = [];
  for (const file of fs.readdirSync(path.join(ROOT, "next")).filter((f) => /^w\d\dd\d\.html$/.test(f))) {
    const id = file.slice(0, 5);
    for (const [, cloud, objective] of readRepo("next/" + file).matchAll(/<h3 class="cloud-h"><span class="cloud-tag">(AWS|Google Cloud)<\/span>(?:Task|Section) (\d\.\d):/g)) {
      (claimed[id] = claimed[id] || []).push((cloud === "AWS" ? "aws-" : "gcp-") + objective);
    }
    if (/Today also touches/.test(readRepo("next/" + file))) touched.push(id);
  }
  assert.deepEqual(Object.keys(claimed), [3, 4, 5].flatMap((w) => [1, 2, 3, 4, 5].map((d) => `w0${w}d${d}`)), "Weeks 3 to 5 have the part, and no other lesson does");
  assert.deepEqual(touched.filter((id) => !claimed[id]), []);
  for (const [id, objectives] of Object.entries(claimed)) {
    assert.equal(objectives.length, 2, id + " claims one objective for each cloud");
    const listed = DATA.exams.flatMap((e) => e.domains.flatMap((d) => d.objectives)
      .filter((o) => o.lessons.includes(id)).map((o) => e.cloud + "-" + o.id));
    assert.deepEqual(listed, objectives, id);
  }
});

test("AC-CLOUD-KEEP: only the map says a lesson teaches an objective; the questions say what they go with", async () => {
  const p = await open({ cloud: "both", role: "trainer" });
  const teaches = p.$$("main p, main li, main span").filter((n) => /^Taught in\b/.test(words(n)) || (/Taught in/.test(words(n)) && !n.querySelector("p, li, span")));
  assert.ok(teaches.length > 0 && teaches.every((n) => n.closest(".rd-cert")));
  assert.deepEqual(p.$$(".cc-counts").map((n) => words(n).match(/Goes with (.*)\.$/)[1]), [
    "Week 1, Day 4, Week 1, Day 5", "Week 2, Day 1, Week 2, Day 3, Week 2, Day 4", "Week 3, Day 5",
    "Week 4, Day 1, Week 4, Day 3, Week 4, Day 4", "Week 5, Day 1, Week 5, Day 2, Week 5, Day 4",
  ].flatMap((line) => [line, line]));
  assert.equal(p.$$(".cp-src").filter((n) => /Goes with Week/.test(words(n))).length, 12);
});

test("AC-CLOUD-KEEP: the practice questions, review, lessons, tables, checklist and other credentials all have a tab", async () => {
  const p = await open();
  const count = (tab, q) => p.doc.getElementById(tab).closest(".cc-view").querySelectorAll(q).length;
  assert.equal(count("step-practice", ".cp-q"), 12);
  assert.equal(count("step-practice", ".cp-week"), 1);
  assert.equal(count("step-certs", "#cert-adjacent a"), 2);
  assert.deepEqual(p.$$(".cc-lessons a").length, 19);
  assert.equal(count("step-how", "table"), 1);
  assert.equal(count("step-how", "#step-handover input[type=checkbox]"), 5);
});

test("AC-CLOUD-KEEP: starting any one lesson turns exactly its own objectives green, in all ten weeks", async () => {
  const p = await open({ cloud: "both" });
  for (const id of new Set(Object.values(MAP).flatMap(([ids]) => ids.split(" ")))) {
    const mine = Object.keys(MAP).filter((o) => MAP[o][0].split(" ").includes(id));
    for (const state of ["in-progress", "done"]) {
      await p.progress({ [id]: state });
      assert.deepEqual(p.green(), mine, `${id} ${state}`);
      for (const n of p.$$("[data-lessons]")) assert.equal(words(n), mine.includes(n.getAttribute("data-objective")) ? "Started" : "Not started", id);
    }
  }
  await p.progress({ w01d1: "done", w01d2: "in-progress" });
  const left = (n) => words(p.$(`.cc-map nav a[href="#${n}"] [data-left]`));
  assert.deepEqual(["aws-1", "aws-2", "aws-3", "gcp-2"].map(left), ["5 not started", "2 not started", "4 not started", "All started"]);
});

test("AC-CLOUD-KEEP: only a saved start or finish is green, and a cleared start goes plain while the page is open", async () => {
  const none = await open({ cloud: "aws" });
  const plainPage = (p, why) => {
    assert.equal(p.doc.body.hasAttribute("data-progress"), false, why);
    assert.equal(p.$$("[data-started]").length, 0, why);
    assert.ok(p.$(".cc-legend").hidden, why);
    assert.doesNotMatch(words(p.$("main")), /not started|All started/i, why);
  };
  plainPage(none, "nothing saved");
  assert.ok(none.$(".cc-signin").hidden, "signed in already");
  for (const state of ["not-started", "banana", "completed", "true"]) plainPage(await open({ cloud: "aws", days: { w01d2: state } }), state);
  const some = await open({ cloud: "aws", days: { w01d2: "in-progress", w02d1: "done" } });
  assert.deepEqual(some.green().filter((id) => id.startsWith("aws-")), ["aws-1.2", "aws-1.3", "aws-1.5", "aws-2.2", "aws-2.4", "aws-4.2"]);
  assert.equal(words(some.$('[data-lessons][data-objective="aws-1.1"]')), "Not started");
  assert.equal(some.$(".cc-legend").hidden, false);
  assert.equal(words(some.$(".cc-legend")), "Green means you’ve started it in a lesson.");
  await some.progress({ w01d2: "not-started" });
  plainPage(some, "cleared while open");
  const read = await open({ cloud: "aws", lesson: { w02d1: { pct: 20 } } });
  assert.ok(read.green().includes("aws-1.3"), "a lesson part read, with no state saved, is started");
  plainPage(await open({ cloud: "aws", days: { w02d1: "not-started" }, lesson: { w02d1: { pct: 20 } } }), "someone else's reading in this browser");
});

test("AC-CLOUD-KEEP: signed out, the bars are plain and one line says what to do", async () => {
  const p = await open({ role: null, cloud: "aws", days: { w01d2: "done", w02d1: "in-progress" } });
  assert.deepEqual(p.green(), []);
  assert.equal(p.doc.body.hasAttribute("data-progress"), false);
  assert.ok(p.$(".cc-legend").hidden);
  assert.equal(p.$(".cc-signin").hidden, false);
  assert.equal(words(p.$(".cc-signin")), "Sign in to see lesson progress here.");
});

test("AC-CLOUD-KEEP: the cloud switch keeps its key and its ?cloud= rule, and the page saves nothing of its own", async () => {
  const link = await open({ search: "?cloud=gcp", cloud: "aws" });
  assert.equal(link.doc.documentElement.getAttribute("data-cloud"), "gcp");
  assert.equal(link.window.localStorage.getItem("fde_cloud_path"), "aws", "a link never saves");
  const p = await open({ cloud: "aws" });
  const before = saved(p), calls = p.requests.length;
  for (const h of ["#practice-w1", "#practice-w1-aws", "#step-certs", "#aws-3", "#step-how", "#this-week"]) await p.go(h);
  await p.go("#practice-w1");
  await p.check("B");
  assert.deepEqual(saved(p), before);
  assert.equal(p.requests.length, calls);
  await p.switchTo("both");
  assert.deepEqual(Object.keys(saved(p)).filter((k) => saved(p)[k] !== before[k]), ["fde_cloud_path", "fde-d:v1"], "the shared key and the page's own older pick, as before");
  assert.equal(p.window.localStorage.getItem("fde_cloud_path"), "both");
  assert.doesNotMatch(readRepo("next/cloud.js"), /localStorage|sessionStorage|fetch\(|sendBeacon|XMLHttpRequest/);
});

test("AC-CLOUD-FACTS: the page is what its source file builds, and every fact there names a source and a date", () => {
  execFileSync(process.execPath, ["next/tools/build-cloud.cjs", "--check"], { cwd: ROOT });
  assert.match(DATA.read, /^\d{4}-\d\d-\d\d$/);
  for (const d of DATA.practices) for (const part of [d.cloud, d.aws, d.gcp]) {
    assert.ok(part.sources.length > 0, `Week ${d.week} has a source`);
    for (const key of part.sources) assert.match(DATA.sources[key][1], /^https:\/\//);
  }
  for (const exam of DATA.exams) for (const [line, read] of exam.format) assert.match(read, /^\d{4}-\d\d-\d\d$/, line);
});

// The facts below are typed here from the checked draft, not read from the file that builds the page, so a slip in that
// file fails. Change one only with a page read again, and its date.
test("AC-CLOUD-FACTS: exam names, prices, lengths, weights and the pass mark are the checked ones", async () => {
  const p = await open({ cloud: "both" });
  assert.deepEqual(p.$$(".cc-exam > [data-col]").map((n) => [words(n.querySelector("h3")), words(n.querySelector("p")), ...[...n.querySelectorAll(".cc-doms a")].map(words)]), [
    ["AWS Certified Generative AI Developer, Professional", "75 questions in 180 minutes, 300 USD. Read Dec 24, 2026.", "Models, data and compliance31% of the exam", "Building and connecting26% of the exam",
      "Safety, security and governance20% of the exam", "Cost, speed and monitoring12% of the exam", "Testing and troubleshooting11% of the exam"],
    ["Google Cloud Professional Agentic Architect", "50 to 60 questions in 2 hours, then labs, 200 USD plus tax. Read Dec 24, 2026.", "Low-code agentsAbout 13% of the exam", "Coding agentsAbout 17% of the exam",
      "Custom agentsAbout 33% of the exam", "Evaluating and deployingAbout 22% of the exam", "Securing and governingAbout 15% of the exam"],
  ]);
  assert.deepEqual(p.$$(".rd-cert").map((n) => [words(n.querySelector("h3")), ...[...n.querySelectorAll(".cc-quiet")].filter((q) => q.parentNode === n).map(words)]), [
    ["AWS Certified Generative AI Developer – Professional", "180 minutes, 75 questions, 300 USD. Read Dec 24, 2026.", "65 of the 75 questions are scored, and the pass mark is 750 of 1,000. Read Oct 14, 2026."],
    ["Google Cloud Professional Agentic Architect", "Part 1: 2 hours, 50 to 60 multiple-choice questions, 200 USD plus tax. Part 2: hands-on labs in Google Skills, after you pass Part 1. Valid for 1 year. Read Dec 24, 2026.",
      "English or Japanese, proctored online or at a test center. Read Dec 2, 2026."],
  ]);
  assert.deepEqual(p.$$(".rd-dom-m").map((n) => words(n).match(/\d+%/)[0]).join(" "), "31% 26% 20% 12% 11% 13% 17% 33% 22% 15%");
});

const RIGHT = {
  1: {
    ask: ["B", "It holds a name, a policy number and an injury. Anyone who can open the log can read them."],
    aws: ["B", "The policy doesn't mask entries that arrived before it was set. A misses that. C is wrong because the policy masks and doesn't delete. D is wrong because Guardrails masks what goes to and from the model; AWS points you to CloudWatch data protection for logs.", "3.2", "20%", "A3 A6 A7"],
    google: ["C", "The name is never stored, so no copy has it. A hides the field in the log bucket, but Google says it isn't redacted in the Cloud Storage copy. B drops the whole entry, and the entries must stay. D screens prompts and responses, not your own log lines. Sensitive Data Protection is on the exam guide's product list. Objective 5.2 doesn't name logging.", "5.2", "about 15%", "G2 G6 G7 G8"],
    marked: ["2", "body: name=Rosa Example, policy=JV-0000-TEST, injury=\"fractured wrist, earlier back surgery\""],
  },
  2: {
    ask: ["C", "It came 3rd and 2nd, so the assistant reads the right page each time."],
    aws: ["D", "This store supports hybrid search, which also looks through the raw text. A and B act after the search, so the page is still missing. C narrows by date and doesn't help match a form number.", "1.5", "31%", "A8 A9"],
    google: ["B", "At 0, only the word search counts, so the meaning search is ignored. A gets more of the same word matches. C swaps the problem, because then form numbers would fail. D takes away the part that works.", "3.2", "about 33%", "G2 G9"],
    marked: ["Both together", "3rd", "2nd"],
  },
  3: {
    ask: ["C", "It waited on the old coverage service with no time limit, so the claim sat there for 20 minutes. Give that call a limit and the claim can fail fast and try again."],
    aws: ["B", "Once the step has a time limit, each slow call ends and gets counted, so the alarm can go off. Errors only show calls that already gave up. The time climbs before that.", "4.3", "12%", "A19 O1"],
    google: ["B", "Once the step has a time limit, each slow call ends and gets counted, so the alarm can go off. Errors only show calls that already gave up. The time climbs before that.", "4.2", "about 22%", "G2 O1"],
    marked: ["3. Check coverage20 min"],
  },
  4: {
    ask: ["C", "Someone or something has to look at the picture and compare it with the words. The model's answer is a note for the adjuster, not a decision."],
    aws: ["C", "It pauses until the token comes back, for up to a year. A isn't supported. B is only an instruction; nothing stops the payment. D handles items one at a time, but doesn't wait for a person.", "2.1", "26%", "A11 A12 A13 A14"],
    google: ["D", "It stops the tool itself until someone confirms. A can be ignored by the model. B is still a model deciding. C finds the mistake after the money has gone.", "5.2", "about 15%", "G2 G11"],
    marked: ["3. Does the photo show the damage described?", "The photo and the customer's words"],
  },
  5: {
    ask: ["B", "The damage, the report and the decision all came before Aug 31, while version 3 was in force. You know which version should have been used. You still don't know which one was used, because nobody wrote it down."],
    aws: ["B", "The \"less than\" and \"greater than\" filters work on numbers, so dates stored that way can be compared before the model sees anything. A still lets the wrong version in. C is a guess, and wrong for recent claims. D removes the version you need.", "1.4", "31%", "A8 A9"],
    google: ["C", "It keeps a version that had started and hadn't ended. A returns versions that began on or after that day. B returns versions that had ended by then. D puts the newest first, which is the mistake you're fixing. Agent Search filters accept <= and >= on dates. Not checked: how Agent Search treats a version with no end date.", "3.2", "about 33%", "G2 G15"],
    marked: ["P-4, version 3", "In force until Aug 31, 2026"],
  },
};

test("AC-CLOUD-FACTS: each right answer, its reason, objective, weight, sources and marked row are the checked ones", async () => {
  const p = await open({ role: "trainer", cloud: "both" });
  for (const [week, facts] of Object.entries(RIGHT)) {
    for (const step of ["ask", "aws", "google"]) {
      const [letter, why, objective, weight, sources] = facts[step];
      const side = p.doc.getElementById(`practice-w${week}-${step}`), said = [...side.querySelector(".cc-ans > div").childNodes].filter((n) => n.tagName).map(text).join(" ");
      assert.equal(side.querySelector("form").getAttribute("data-answer"), letter, side.id);
      assert.deepEqual([...side.querySelectorAll("[data-right] input")].map((i) => i.value), [letter], side.id);
      const reason = `${letter} is right. ${why}`;
      assert.ok(said.includes(reason) && /^(Why not the others|Counts toward )/.test(said.split(reason)[1].trim()), side.id + ": " + said);
      if (step === "ask") continue;
      const exam = step === "aws" ? "AWS" : "Google Cloud", counts = side.querySelector(".cc-counts");
      assert.match(words(counts), new RegExp(`^Counts toward ${exam} exam objective ${objective.replace(".", "\\.")}, .* is ${weight} of that exam\\. Goes with `), side.id);
      assert.equal(counts.querySelector("a").getAttribute("href"), `#${step === "aws" ? "aws" : "gcp"}-${objective[0]}`);
      assert.deepEqual([...side.querySelectorAll(".cc-src a")].map((a) => a.getAttribute("href")), sources.split(" ").map((k) => DATA.sources[k][1]), side.id);
    }
    assert.deepEqual([...p.doc.getElementById("practice-w" + week).querySelectorAll(".cc-main [data-hot]")].map(text), facts.marked, `Week ${week}'s marked row`);
  }
});

test("AC-CLOUD-FACTS: the cloud tables and pictures say what was checked, and what wasn't", async () => {
  const p = await open({ role: "trainer", cloud: "both" });
  const rows = (w) => [...p.doc.getElementById("practice-w" + w).querySelectorAll(".cc-clouds tbody tr")]
    .map((tr) => [text(tr.querySelector("th")), ...[...tr.querySelectorAll("td")].map((td) => text(td).replace(/^(AWS|Google Cloud)/, ""))]);
  assert.deepEqual(rows(1), [
    ["Service", "Amazon CloudWatch Logs", "Sensitive Data Protection"],
    ["Setting", "A data protection policy on the log group", "A content.deidentify call, listing the kinds of data to find"],
    ["What it does", "Masks matching data when someone reads the log. Only people with the logs:Unmask permission see the original.", "Your code sends the text first and gets it back with names and medical terms replaced, then writes the log."],
    ["What it misses", "Anything logged before the policy was switched on. It finds full names in Latin letters only. The health types cover things like insurance and medical ID numbers, not a written injury note. A policy number needs your own pattern.", "Anything your code doesn't send to it. It finds likely matches, so test it on your own notes."],
  ]);
  assert.deepEqual(rows(2), [
    ["Service", "Amazon Bedrock Knowledge Bases", "Vector Search"],
    ["Setting", "overrideSearchType set to HYBRID", "A HybridQuery, with rrf_ranking_alpha between 0 and 1"],
    ["What it does", "Searches by meaning and through the raw text", "Merges a search by meaning with a search by words. 0.5 counts both the same."],
    ["What to watch", "Works only with Amazon RDS, OpenSearch Serverless and MongoDB stores that have a filterable text field. With anything else it searches by meaning only.", "You supply both kinds of vector. At 1, or left out, only meaning counts. At 0, only words count."],
  ]);
  const steps = "Each step, how long it took, and whether it failed. Model calls can also show tokens.";
  assert.deepEqual(rows(3), [
    ["What you add", "AWS Distro for OpenTelemetry", "OpenTelemetry"],
    ["Where you look", "Amazon CloudWatch", "Cloud Trace"],
    ["What you see", steps, steps],
    ["What to watch", "Searching the steps in CloudWatch may need Transaction Search turned on once. It depends on where the app runs.", "Not checked: whether any setup is needed first."],
  ]);
  assert.deepEqual(rows(4), [
    ["Reads the photo", "Amazon Bedrock, Converse: send the image and the words in one message", "Gemini: add the image to the request"],
    ["Waits for the adjuster", "AWS Step Functions, a task ending in .waitForTaskToken", "Agent Development Kit, FunctionTool(..., require_confirmation=True)"],
    ["What the wait does", "Pauses the work until your app sends the token back with the adjuster's answer", "Pauses before the tool runs and asks for a yes or no"],
    ["What to watch", "Use a Standard workflow. Express workflows don't support this wait.", "It doesn't work with DatabaseSessionService or VertexAiSessionService, so check where you keep sessions."],
  ]);
  assert.deepEqual(rows(5), [
    ["Service", "Amazon Neptune", "Spanner Graph"],
    ["What you store", "Each version as its own record with a start and end date, linked to the claim that cites it", "The same, as tables that Spanner reads as a graph"],
    ["How you ask", "openCypher. Dates can be stored as real dates with datetime(). Comparing two of them in a filter is not checked.", "GQL, with the date test inside MATCH, such as WHERE p.birthday < '1990-01-10' in Google's example"],
    ["What to watch", "The course's Neo4j queries may need rewriting.", "Needs the Enterprise or Enterprise Plus edition. Not on the exam guide's product list."],
  ]);
  assert.match(text(p.$("#practice-w4-cloud")), /Not checked: how well either cloud covers up cars, faces or cards in a photo\. Google's Sensitive Data Protection draws solid boxes over the sensitive text it finds\./);
  const picture = (w) => [...p.doc.getElementById("practice-w" + w).querySelectorAll(".cc-pic tbody tr")].map((tr) => [...tr.querySelectorAll("th, td")].map(text));
  assert.deepEqual(picture(2), [['"water came up through the floor drain"', "41st", "2nd", "3rd"], ['"form JV-TEST-07"', "1st", "19th", "2nd"]]);
  assert.deepEqual(picture(5), [["P-4, version 3", "In force until Aug 31, 2026"], ["P-4, version 4", "In force from Sep 1, 2026"], ["Damage happened", "Aug 10, 2026"], ["Customer reported it", "Aug 12, 2026"],
    ["Claim decided", "Aug 26, 2026"], ["Customer disputed the decision", "Sep 15, 2026"], ["Version named in the decision", "Not recorded"]]);
});

test("AC-CLOUD-FACTS: the practice questions keep their answers", async () => {
  const p = await open({ cloud: "both" });
  assert.equal(p.$$(".cp-q").map((q) => q.getAttribute("data-answer")).join(""), "BBBBBBAAABBA");
});

test("AC-CLOUD-FACTS: exam facts show the date read, the client is Dana, and nothing passes as a real exam question", async () => {
  const p = await open({ cloud: "both" }), page = words(p.$("main"));
  for (const n of p.$$(".rd-cert .cc-quiet").filter((q) => q.parentNode.classList.contains("rd-cert"))) assert.match(words(n), /Read [A-Z][a-z]{2} \d{1,2}, 2026\.$/);
  for (const n of p.$$(".cc-src")) assert.match(words(n), /^Read [A-Z][a-z]{2} \d{1,2}, 2026: /);
  assert.doesNotMatch(readRepo("next/certifications.html"), /UNCHECKED|Agnes/);
  assert.equal(p.$$(".cc-said").every((n) => /Dana Whitfield, claims operations$/.test(words(n))), true);
  assert.doesNotMatch(page, /(real|actual|past) exam question(?!s\. )/i);
  assert.match(page, /they are not real exam questions/);
});

test("AC-CLOUD-LINKS: every address the page had opens the tab that holds it", async () => {
  const p = await open({ cloud: "both" });
  const were = { "step-practice": ["step-practice", "practice-title", "step-review", "review-title", "review-w1", ...Array.from({ length: 12 }, (_, i) => "q" + (i + 1))],
    "step-certs": ["step-certs", "step-adjacent", "adjacent-title", "cert-adjacent"], "step-lessons": ["step-lessons", "lessons-title", "provider-pages"],
    "step-how": ["step-how", "how-title", "step-project", "project-title", "step-handover", "team-title"] };
  for (const [tab, ids] of Object.entries(were)) for (const id of ids) {
    await p.go("#this-week");
    await p.go("#" + id);
    assert.ok(p.view().querySelector("#" + id) || p.view().id === id, `#${id} is on screen`);
    const on = p.$$(".cc-tabs a[aria-current]");
    assert.deepEqual(on.map((a) => a.getAttribute("href")), ["#" + tab], "#" + id);
  }
  await p.go("#nowhere");
  assert.equal(p.$$(".cc-view[data-on]").length, 1, "an unknown address never empties the page");
});

test("AC-CLOUD-LINKS: a damaged address is no address: the page opens on This week with no error", async () => {
  for (const hash of ["#%", "#%E0%A4%A"]) {
    const p = await open({ hash, cloud: "aws" });
    assert.ok(p.view().querySelector("#this-week"), hash);
    assert.ok(p.$$(".cc-weeks li").length === 5);
    await p.go("#practice-w2");
    await p.go(hash);
    assert.ok(p.view().querySelector("#this-week"), hash + " after a practice");
  }
});

test("AC-CLOUD-LINKS: picking an exam part beside the list gives it an address and shows it", async () => {
  const p = await open({ hash: "#step-certs", cloud: "aws", width: 1280 });
  p.$('.cc-map nav a[href="#aws-3"]').click();
  await p.settle();
  assert.equal(p.window.location.hash, "#aws-3");
  assert.deepEqual(p.$$('.rd-cert[data-col="aws"] .rd-dom[data-on]').map((n) => n.id), ["aws-3"]);
  assert.deepEqual(p.$$('.rd-cert[data-col="aws"] nav a[aria-current]').map((n) => n.getAttribute("href")), ["#aws-3"]);
});

test("AC-CLOUD-LINKS: every link on the page lands, and without scripts everything reads in full", async () => {
  const p = await open({ cloud: "both", role: "trainer" });
  for (const a of p.$$("main a[href]")) {
    const [file, id] = a.getAttribute("href").split("#");
    if (/^https:/.test(file)) continue;
    if (!file) assert.ok(p.doc.getElementById(id), "#" + id);
    else assert.ok(readRepo("next/" + file.split("?")[0]).length > 0, file);
  }
  const css = readRepo("next/cloud.css");
  for (const rule of css.match(/^[^@\n{}]*\.cc-(?:view|practice|side|main):not\(\[data-on\]\)[^{]*\{ display: none; \}/gm) || []) assert.match(rule, /^html\.js /, rule);
});
