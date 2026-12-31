"use strict";
// The AI interview from Start to its results, on the real page scripts. The service and the microphone are stand-ins.
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage } = require("./support/page-model.cjs");

const RUN = ["data.js", "auth.js", "open-weeks.js", "live.js", "stt.js", "practice.js"];
// What the page model leaves out: on* handlers, removeEventListener, reply headers, and a browser that listens and talks.
const SETUP = `(function () {
  var proto = Object.getPrototypeOf(document.createElement("i")), fetched = window.fetch, put = window.localStorage.setItem, drop = window.localStorage.removeItem;
  ["click", "input"].forEach(function (type) {
    Object.defineProperty(proto, "on" + type, { configurable: true, set: function (run) {
      if (!this["_" + type]) this.addEventListener(type, function (e) { return this["_" + type](e); });
      this["_" + type] = run;
    } });
  });
  window.removeEventListener = proto.removeEventListener = function () {};
  window.fetch = function () { return fetched.apply(window, arguments).then(function (r) { r.headers = { get: function () { return "application/json"; } }; return r; }); };
  window.saves = [];
  window.localStorage.setItem = function (k, v) { window.saves.push(k); put(k, v); };
  window.localStorage.removeItem = function (k) { window.saves.push(k); drop(k); };
  window.SpeechRecognition = function () { window.mic = this; this.start = this.stop = function () {}; };
  window.hear = function (text) { window.mic.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: false })] }); };
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  window.aloud = [];
  // a PDF maker that only notes the words it is given
  window.pdfText = [];
  window.pdfBars = [];
  window.jspdf = { jsPDF: function () {
    return new Proxy({}, { get: function (_, part) {
      return part === "text" ? function (t) { window.pdfText.push(String(t)); } : part === "roundedRect" ? function (x, y, w, h) { window.pdfBars.push(h); } : part === "splitTextToSize" ? function (t) { return [t]; } : function () { return 1; };
    } });
  } };
  window.speechSynthesis = { speaking: false, cancel: function () { this.speaking = false; }, speak: function (u) { window.aloud.push(u.text); this.speaking = true; } };
})();`;
const SCORES = [86, 84, 62, 80, 78, 81, 74, 76, 79, 80];
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const picture = (node) => (node.nodeType === 3 ? node.data : `<${node.localName} ${[...node.attributes].join(" ")}>${node.childNodes.map(picture).join("")}</>`);

// judge(n, attempt) and finish(attempt) answer "hold", "fail", "off" (nothing comes back) or nothing for a normal reply.
// judge can also answer "later" (saved, graded later), and finish a whole reply. general: false keeps every question in the week. mark is added to every text the service sends.
async function open({ judge = () => "", finish = () => "", attempts = 3, practice = false, best = false, week = 3, total = 10, general = true, width, mark = "", stay = false } = {}) {
  const asked = {}, held = {}, lost = new Set();
  let finishes = 0;
  const hold = (key) => new Promise((resolve) => { held[key] = resolve; });
  const questions = SCORES.slice(0, total).map((_, i) => ({ id: `q${i + 1}`, prompt: `Sample prompt ${i + 1}?${mark}`, week: general && i === 9 ? 0 : week }));
  const page = await openPage("next/ai-interview.html", {
    run: RUN, width, identity: { role: "learner", name: "Avery Example" }, files: { "auth.js": SETUP }, now: new Date(2026, 11, 25, 10).getTime(),
    async answer(route, init) {
      const body = init.body ? JSON.parse(init.body) : {};
      if (route === "/session") return { ok: true, practice, attemptsRemaining: attempts };
      if (route === "/interview/start") return { ok: true, interviewId: "run-1", questions };
      if (route === "/judge") {
        const id = body.questionId, n = Number(id.slice(1));
        asked[id] = (asked[id] || 0) + 1;
        const how = judge(n, asked[id]);
        if (how === "hold") await hold(id);
        if (how === "off") throw new Error("offline");
        if (how === "later") { lost.add(id); return { status: 502, body: { ok: false, error: "judge_failed", pending: true } }; }
        if (how === "fail") { lost.add(id); return { status: 500, body: { ok: false } }; }
        lost.delete(id);
        return { ok: true, score: 97, modelAnswer: `Model ${n}${mark}` };
      }
      if (route === "/interview/finish") {
        const how = finish(++finishes);
        if (how === "hold") await hold("finish");
        if (how === "fail") return { status: 502, body: { ok: false } };
        if (how === "off") throw new Error("offline");
        if (how && typeof how === "object") return how;
        return { ok: true, interviewScore: 78, personalBestToday: best, overall: { summary: "Clear overall." + mark, topStrengths: ["Named the owner" + mark], focusAreas: ["Timeouts" + mark], softSkills: "Steady pace." + mark },
          perQuestion: questions.map((q, i) => ({ questionId: q.id, idx: i, prompt: q.prompt, score: lost.has(q.id) ? 0 : SCORES[i], strengths: lost.has(q.id) ? [] : [`Worked ${i + 1}.${mark}`], improvements: lost.has(q.id) ? [] : [`Improve ${i + 1}.${mark}`], delivery: lost.has(q.id) ? "" : `Delivery ${i + 1}.${mark}` })) };
      }
      return { ok: true };
    },
  });
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.tick = async () => { for (let i = 0; i < 12; i++) await page.settle(); };
  page.shown = (q) => { const n = page.$(q); return !!n && [n, ...n.ancestors()].every((e) => !e.hidden); };
  page.click = async (q) => { assert.ok(page.shown(q), q + " is there to press"); page.$(q).click(); await page.tick(); };
  page.release = async (key) => { held[key](); await page.tick(); };
  page.screen = () => page.$$(".iv-screen").filter((s) => !s.hidden).map((s) => s.dataset.screen).join();
  page.calls = () => page.requests.filter((r) => /\/(session|interview\/\w+|judge)$/.test(r.url)).map((r) => [new URL(r.url).pathname, JSON.parse(r.init.body)]);
  page.sent = (route) => page.calls().filter(([to]) => to === route).map(([, body]) => body);
  page.write = async (text) => { await page.click("[data-type]"); page.$("#iv-ans").value = text; };
  page.answer = async (text) => { await page.write(text); await page.click("[data-submit]"); };
  page.answerAll = async () => { for (let i = 1; i <= total; i++) await page.answer(`Answer ${i}.`); };
  page.record = async (text) => { await page.click("[data-rec]"); if (text) page.window.hear(text); };
  // Enter held down: the first press and its repeats, each going to whatever has the focus by then
  page.hold = async (repeats) => {
    for (let i = 0; i <= repeats; i++) {
      const at = page.doc.activeElement;
      if (!at.dispatch("keydown", { key: "Enter", repeat: i > 0 }).defaultPrevented) { if (at.localName === "button") at.click(); else if (at.localName === "textarea") at.value += "\n"; }
      await page.tick();
    }
  };
  page.stage = () => [words(page.$("#iv-s-h")), ...page.$$(".ivw-steps li").map((li) => li.dataset.st)];
  page.heard = async () => { await page.wait(50); return words(page.$("#iv-live")); };
  await page.click('[data-mode="interview"]');
  await page.click('[data-week="1"]');
  await page.click(`[data-week="${week}"]`);
  if (stay) return page; // still on the setup screen
  await page.click("#iv-start");
  assert.equal(page.screen(), "question");
  return page;
}

test("AC-IV-QUIET: Submit opens the next question while the answer is still being graded", async () => {
  const page = await open({ judge: () => "hold" });
  await page.answer("Answer 1.");
  assert.equal(words(page.$("#iv-q-h")), "Question 2 of 10. Sample prompt 2?");
  assert.ok(page.shown("[data-rec]"), "ready for the next answer");
  assert.ok(page.doc.activeElement === page.$("#iv-q-h"), "the new question has the focus");
  assert.equal(await page.heard(), "Answer saved. Question 2.");
  await page.answer("Answer 2.");
  assert.equal(words(page.$("#iv-q-h")), "Question 3 of 10. Sample prompt 3?");
  assert.equal(page.sent("/judge").length, 1, "one answer is graded at a time, in order");
});

test("AC-IV-QUIET: a question looks the same whether the answers before it were graded, failed or are still waiting", async () => {
  const seen = [];
  for (const judge of [() => "", () => "fail", () => "hold"]) {
    const page = await open({ judge });
    await page.answer("Answer 1.");
    await page.answer("Answer 2.");
    await page.wait(5000);
    page.window.speechSynthesis.speaking = false;
    await page.wait(500);
    const view = page.$('[data-screen="question"]');
    assert.doesNotMatch(words(view), /97|Model|score|feedback|again|reread/i);
    seen.push(picture(view));
  }
  assert.ok(seen[0] === seen[1], "a failed grade shows nothing");
  assert.ok(seen[0] === seen[2], "a waiting grade shows nothing");
});

test("AC-IV-QUIET: the strip says answered, here and to come", async () => {
  const page = await open();
  await page.answer("Answer 1.");
  await page.answer("Answer 2.");
  const cells = page.$$(".ivq-strip li");
  assert.equal(cells.length, 10);
  assert.deepEqual(cells.slice(0, 4).map(words), ["Question 1, answered", "Question 2, answered", "Question 3, you’re here", "Question 4, to come"]);
  assert.deepEqual(cells.map((c) => c.getAttribute("aria-current")).filter(Boolean), ["step"]);
});

test("AC-IV-STAGES: each stage waits for its own call, however long that takes", async () => {
  const page = await open({ judge: (n) => (n === 10 ? "hold" : ""), finish: () => "hold" });
  await page.answerAll();
  assert.deepEqual(page.stage(), ["Grading your final answer", "now", "next", "next"]);
  assert.equal(words(page.$("#iv-s-msg")), "9 of 10 are graded.");
  assert.equal(words(page.$("#ivp-s-prog")), "9 of 10");
  await page.wait(60000);
  assert.deepEqual(page.stage(), ["Grading your final answer", "now", "next", "next"], "a minute alone changes nothing");
  assert.equal(page.sent("/interview/finish").length, 0, "the overall score is not asked for yet");

  await page.release("q10");
  assert.deepEqual(page.stage(), ["Working out your overall score", "done", "now", "next"]);
  assert.equal(words(page.$("#ivp-s-prog")), "10 of 10");
  assert.equal(await page.heard(), "Working out your overall score. Grading is finished.", "said to a screen reader");
  await page.wait(60000);
  assert.deepEqual(page.stage(), ["Working out your overall score", "done", "now", "next"]);

  await page.release("finish");
  assert.equal(page.screen(), "results");
  assert.equal(await page.heard(), "Your results are ready.");
});

test("AC-IV-STAGES: with several answers left, the count drops as each one lands", async () => {
  const page = await open({ judge: (n) => (n >= 8 ? "hold" : ""), finish: () => "hold" }), seen = [];
  await page.answerAll();
  for (const id of ["q8", "q9", "q10"]) { seen.push(`${page.stage()[0]}, ${words(page.$("#ivp-s-prog"))}`); await page.release(id); }
  seen.push(page.stage()[0]);
  assert.deepEqual(seen, ["Grading your last 3 answers, 7 of 10", "Grading your last 2 answers, 8 of 10", "Grading your final answer, 9 of 10", "Working out your overall score"]);
});

test("AC-IV-STAGES: an answer that couldn't be graded is never called graded", async () => {
  const page = await open({ judge: (n) => (n === 4 ? "fail" : ""), finish: () => "hold" });
  await page.answerAll();
  assert.equal(words(page.$("#iv-s-msg")), "1 answer couldn’t be graded. The rest are in.");
  assert.equal(words(page.$("#ivp-s-prog")), "9 of 10");
  assert.equal(page.$$(".ivw-cells [data-done]").length, 9);
});

// Every wait a learner can meet: how many questions, what grading and the score call do, then the heading, the line under it and the three stages.
const once = (...held) => (n) => (held.includes(n) ? "hold" : "");
const lose = (...bad) => (n) => (bad.includes(n) ? "fail" : "");
const wait = () => "hold", miss = () => "fail";
const FINAL = "Grading your final answer", SCORE = "Working out your overall score", GONE = "Your score didn’t come back", AGAIN = "Trying again asks for the score only.";
const WAITS = [
  ["the last of 10 is being graded", 10, once(10), wait, FINAL, "9 of 10 are graded.", "now next next"],
  ["three of 10 are left", 10, once(8), wait, "Grading your last 3 answers", "7 of 10 are graded.", "now next next"],
  ["one of three is graded", 3, once(2), wait, "Grading your last 2 answers", "1 of 3 is graded.", "now next next"],
  ["nothing is graded yet", 3, once(1), wait, "Grading your last 3 answers", "", "now next next"],
  ["the only answer is being graded", 1, once(1), wait, FINAL, "", "now next next"],
  ["one failed and the last is being graded", 10, (n) => lose(4)(n) || once(10)(n), wait, FINAL, "8 of 10 are graded. 1 answer couldn’t be graded.", "now next next"],
  ["all but the last failed", 3, (n) => lose(1, 2)(n) || once(3)(n), wait, FINAL, "2 answers couldn’t be graded.", "now next next"],
  ["all graded", 10, once(), wait, SCORE, "Grading is finished.", "done now next"],
  ["all but one graded", 10, lose(4), wait, SCORE, "1 answer couldn’t be graded. The rest are in.", "done now next"],
  ["one of three graded", 3, lose(1, 2), wait, SCORE, "2 answers couldn’t be graded. The rest are in.", "done now next"],
  ["every grade failed", 3, miss, wait, SCORE, "3 answers couldn’t be graded.", "bad now next"],
  ["the only grade failed", 1, miss, wait, SCORE, "1 answer couldn’t be graded.", "bad now next"],
  ["no score, all graded", 3, once(), miss, GONE, `Your answers are in and graded, but the overall score is missing. ${AGAIN}`, "done bad next"],
  ["no score, one not graded", 3, lose(2), miss, GONE, `Your answers are in. 1 answer couldn’t be graded. The overall score is missing too. ${AGAIN}`, "done bad next"],
  ["no score, nothing graded", 3, miss, miss, GONE, `Your answers are in. 3 answers couldn’t be graded. The overall score is missing too. ${AGAIN}`, "bad bad next"],
];
for (const [name, total, judge, finish, heading, line, stages] of WAITS) {
  test(`AC-IV-STAGES: the wait says only what is true when ${name}`, async () => {
    const page = await open({ total, judge, finish });
    await page.answerAll();
    assert.deepEqual([words(page.$("#iv-s-h")), words(page.$("#iv-s-msg")), page.stage().slice(1).join(" ")], [heading, line, stages]);
    assert.equal(page.$$(".ivw-steps li").filter((li) => /failed/.test(words(li))).length, stages.split("bad").length - 1, "a failed stage says so in words");
  });
}

test("AC-IV-STAGES: a screen reader hears each stage once, not a count for every grade", async () => {
  const page = await open({ judge: (n) => (n >= 8 ? "hold" : ""), finish: () => "hold" });
  await page.answerAll();
  const first = await page.heard();
  for (const id of ["q8", "q9"]) {
    await page.release(id);
    assert.equal(words(page.$("#iv-live")), first, "nothing new is said");
    assert.equal(await page.heard(), first);
  }
  await page.release("q10");
  assert.equal(await page.heard(), "Working out your overall score. Grading is finished.");
});

test("AC-IV-FAIL: a grade that fails once is asked for again with the same answer, and twice at most", async () => {
  const page = await open({ judge: (n, attempt) => (n === 7 || (n === 4 && attempt === 1) ? "fail" : "") });
  await page.answerAll();
  const asked = (id) => page.sent("/judge").filter((b) => b.questionId === id);
  assert.deepEqual(["q3", "q4", "q7"].map((id) => asked(id).length), [1, 2, 2]);
  assert.deepEqual(asked("q4")[0], asked("q4")[1]);
  assert.match(words(page.$('[data-q="3"]')), /80, Strong$/, "the second attempt's grade counts");
  assert.match(words(page.$('[data-q="6"]')), /Not scored$/);
});

test("AC-IV-FAIL: a missing overall score says so, and Try again asks for that score only", async () => {
  const page = await open({ finish: (attempt) => (attempt < 3 ? "fail" : "") });
  await page.answerAll();
  for (const attempt of [1, 2]) {
    assert.deepEqual(page.stage(), ["Your score didn’t come back", "done", "bad", "next"]);
    assert.equal(words(page.$("#iv-s-msg")), "Your answers are in and graded, but the overall score is missing. Trying again asks for the score only.");
    assert.ok(page.doc.activeElement === page.$("#iv-s-retry button"), "Try again has the focus");
    assert.match(await page.heard(), /^Your score didn’t come back\./);
    assert.deepEqual(page.sent("/interview/finish").length, attempt);
    await page.click("#iv-s-retry button");
  }
  assert.equal(page.screen(), "results");
  assert.equal(page.sent("/judge").length, 10, "no answer is sent again");
  assert.equal(page.sent("/interview/start").length, 1, "no second try is used");
  await page.click('[data-q="0"]');
  assert.match(words(page.$(".ivr-said")), /Answer 1\./, "nothing was lost");
});

test("AC-IV-FAIL: while a second try runs, the button is gone and the stage is back to working it out", async () => {
  const page = await open({ finish: (attempt) => (attempt === 1 ? "fail" : "hold") });
  await page.answerAll();
  await page.click("#iv-s-retry button");
  assert.ok(!page.shown("#iv-s-retry"));
  assert.deepEqual(page.stage(), ["Working out your overall score", "done", "now", "next"]);
  assert.ok(page.doc.activeElement === page.$("#iv-s-h"), "focus stays on the page");
});

test("AC-IV-RESULTS: every score, note, answer and strong answer has a place", async () => {
  const page = await open({ best: true });
  await page.answerAll();
  const deck = words(page.$(".ivr .ivd"));
  for (const part of ["Strong", "78 of 100", "Your best today.", "Strong is 70 to 89. Client-ready starts at 90.", "Clear overall.", "Named the owner", "Timeouts", "Steady pace.", "This isn’t saved. Save the PDF before you leave.", "2 interviews left today.", "Run again with this week", "Change weeks"]) assert.ok(deck.includes(part), part);
  assert.equal(words(page.$("#iv-r-h")), "AI interview, Week 3");
  assert.equal(words(page.$("#ivp-dl-h")), "Downloads mock-interview-W3-AE.pdf");
  assert.ok(words(page.$(".ivr-rows ~ ul")).startsWith("Week 3, 9 questions: 78, Strong"));
  assert.match(words(page.$(".ivr-rows ~ ul")), /General, 1 question: 80, Strong/);
  assert.equal(words(page.$("#ivr-one-h")), "Question 3, 62, Benchmark", "the lowest is open first");
  assert.deepEqual(page.$$("[data-low]").map((b) => b.dataset.q), ["2"]);
  for (let i = 0; i < 10; i++) {
    await page.click(`[data-q="${i}"]`);
    assert.deepEqual(page.$$('[data-q][aria-pressed="true"]').map((b) => b.dataset.q), [String(i)]);
    const one = words(page.$("#ivr-one"));
    for (const part of [`Sample prompt ${i + 1}?`, `${SCORES[i]}, `, `Worked ${i + 1}.`, `Improve ${i + 1}.`, `Delivery ${i + 1}.`, `Answer ${i + 1}.`, `Model ${i + 1}`]) assert.ok(one.includes(part), part);
  }
  assert.equal(words(page.$("#ivr-one-h")), "Question 10, general, 80, Strong", "a question from outside the week says so");
});

test("AC-IV-RESULTS: an answer that couldn't be scored opens first, says so and keeps its words", async () => {
  const page = await open({ judge: (n) => (n === 5 ? "fail" : "") });
  await page.answerAll();
  assert.equal(words(page.$(".ivr-gap")), "1 answer couldn’t be scored. It counts as 0 in the score.");
  assert.equal(words(page.$("#ivr-one-h")), "Question 5, not scored");
  assert.match(words(page.$("#ivr-one")), /It counted as 0\. Your answer is still below\..*Answer 5\./);
  const row = page.$('[data-q="4"]');
  assert.match(words(row), /Not scored$/);
  assert.ok(!row.querySelector("i"), "no bar for a score that doesn't exist");
  assert.deepEqual(page.$$("[data-low]").map((b) => b.dataset.q), ["2"], "the lowest is the lowest real score");
});

test("AC-IV-RESULTS: with no tries left, Run again is off and says why", async () => {
  const page = await open({ attempts: 1 });
  await page.answerAll();
  assert.ok(page.$("#ivp-again").hasAttribute("disabled"));
  assert.match(words(page.$(".ivr-keep")), /No interviews left today\. Back tomorrow\.$/);
});

test("AC-IV-RESULTS: text from the service and the learner is shown as text, never run as HTML", async () => {
  const mark = "<img src=x>";
  const page = await open({ total: 2, mark });
  await page.answer("Mine 1." + mark);
  await page.answer("Mine 2." + mark);
  await page.click('[data-q="0"]');
  const view = words(page.$(".ivr"));
  for (const part of ["Sample prompt 1?", "Clear overall.", "Named the owner", "Timeouts", "Steady pace.", "Worked 1.", "Improve 1.", "Delivery 1.", "Mine 1.", "Model 1"]) assert.ok(view.includes(part + mark), part);
  assert.equal(page.$$(".ivr img").length, 0);
});

test("AC-IV-RESULTS: in one column a row takes the focus to its feedback; in columns it keeps it", async () => {
  for (const [width, target] of [[800, "#ivr-one-h"], [1280, '[data-q="6"]']]) {
    const page = await open({ width });
    await page.answerAll();
    page.$('[data-q="6"]').focus();
    await page.click('[data-q="6"]');
    assert.ok(page.doc.activeElement === page.$(target), `${width} wide`);
    assert.match(words(page.$("#ivr-one-h")), /^Question 7, /);
  }
});

test("AC-IV-RESULTS: one question is called one question, on the page and in the PDF", async () => {
  const page = await open({ total: 1 });
  assert.equal(page.$(".ivq-strip").getAttribute("aria-label"), "1 question");
  await page.answerAll();
  assert.equal(words(page.$(".ivr-head p")), "Dec 25, 2026. 1 question, 1 minute.");
  await page.click("#iv-dl");
  assert.ok(page.window.pdfText.some((t) => t.includes("1 question")), "the PDF has its line");
  assert.doesNotMatch([...page.window.pdfText].join("|"), /1 questions/);
});

test("AC-IV-RESULTS: leaving gives the window back to the page", async () => {
  const page = await open();
  for (const [screen, go] of [["question", () => {}], ["results", page.answerAll], ["lobby", () => page.click('.ivr [data-show="lobby"]')]]) {
    await go();
    assert.equal(page.screen(), screen);
    assert.equal(page.doc.body.dataset.iv, screen, "interview.css reads this for the full window");
  }
});

test("AC-IV-KEEP: a whole interview sends the same calls in the same order and saves nothing in the browser", async () => {
  const page = await open();
  await page.answerAll();
  assert.equal(page.screen(), "results");
  const typed = (n) => ({ interviewId: "run-1", questionId: `q${n}`, transcript: `Answer ${n}.`, delivery: { durationMs: null, words: 2, wpm: null, fillerCount: 0, fillerRate: 0, mode: "typed" } });
  assert.deepEqual(page.calls(), [
    ["/session", { passcode: "SYNTHETIC-CODE" }],
    ["/interview/start", { passcode: "SYNTHETIC-CODE", days: ["w03d1", "w03d2", "w03d3", "w03d4", "w03d5"], cumulative: false, count: 15 }],
    ...SCORES.map((_, i) => ["/judge", typed(i + 1)]),
    ["/interview/finish", { interviewId: "run-1" }],
  ]);
  assert.deepEqual([...page.window.saves].filter((key) => key !== "fde_batch"), []);   // which batch the login is in, not the interview
});

test("AC-IV-KEEP: a spoken answer shows its words, stops at two minutes and sends its pace", async () => {
  const page = await open();
  await page.click("[data-rec]");
  page.window.hear("um the adjuster says yes");
  assert.equal(words(page.$(".ivq-words")), "um the adjuster says yes");
  await page.wait(60000);
  assert.equal(words(page.$("#iv-clock b")), "1:00");
  await page.wait(60000);
  assert.equal(page.$("#iv-ans").value, "um the adjuster says yes");
  await page.click("[data-submit]");
  assert.deepEqual(page.sent("/judge")[0].delivery, { durationMs: 120000, words: 5, wpm: 3, fillerCount: 1, fillerRate: 0.2, mode: "speech" });
});

test("AC-IV-KEEP: the bars move while words arrive and rest when they stop", async () => {
  const page = await open();
  const moving = () => page.$(".ivq-you .ivq-bars").hasAttribute("data-on");
  await page.record("the adjuster");
  assert.ok(moving());
  await page.wait(1000);
  assert.ok(!moving());
});

test("AC-IV-KEEP: what the browser sends after Stop changes nothing", async () => {
  const page = await open();
  await page.record("the adjuster approves");
  await page.click("[data-stop]");
  page.$("#iv-ans").value = "My own words.";
  const before = picture(page.$("#iv-ans-box")), box = page.$("#iv-ans");
  page.window.hear("the adjuster approves it");
  page.window.mic.onerror({ error: "network" });
  await page.tick();
  assert.ok(picture(page.$("#iv-ans-box")) === before, "the bars rest and the count stands");
  assert.ok(page.$("#iv-ans") === box);
  assert.equal(box.value, "My own words.");

  const first = page.window.mic;
  await page.click("[data-rec]");
  page.window.hear("second time");
  first.onerror({ error: "network" });
  await page.tick();
  assert.equal(words(page.$(".ivq-words")), "second time", "the first recording's error leaves the second one running");
  assert.ok(page.shown("[data-stop]"));
});

test("AC-IV-KEEP: speech that fails part-way keeps the words it heard and their pace", async () => {
  const page = await open();
  await page.record("the adjuster says yes");
  await page.wait(30000);
  page.window.mic.onerror({ error: "network" });
  await page.tick();
  assert.equal(page.$("#iv-ans").value, "the adjuster says yes");
  assert.equal(words(page.$("#iv-ans-h")), "Speech capture stopped early. Check the words it heard, type the rest, then submit.");
  await page.click("[data-submit]");
  assert.deepEqual(page.sent("/judge")[0].delivery, { durationMs: 30000, words: 4, wpm: 8, fillerCount: 0, fillerRate: 0, mode: "speech" });
});

test("AC-IV-KEEP: when speech is refused there is a box to type in", async () => {
  const page = await open();
  await page.record();
  page.window.mic.onerror({ error: "not-allowed" });
  await page.tick();
  assert.ok(page.doc.activeElement === page.$("#iv-ans"), "the box is there and has the focus");
  assert.equal(words(page.$("#iv-ans-h")), "Speech capture isn’t working in this browser right now, so type your answer.");
  page.$("#iv-ans").value = "Typed then.";
  await page.click("[data-submit]");
  assert.equal(page.sent("/judge")[0].transcript, "Typed then.");
  assert.equal(page.sent("/judge")[0].delivery.mode, "typed");
});

test("AC-IV-KEEP: Record again that hears nothing, or fails first, brings the last answer back with its edits and pace", async () => {
  for (const [end, hint] of [
    [(page) => page.click("[data-stop]"), "Nothing new was heard, so your last answer is back."],
    [async (page) => { page.window.mic.onerror({ error: "network" }); await page.tick(); }, "Speech capture isn’t working in this browser right now, so your last answer is back."],
  ]) {
    const page = await open();
    await page.record("the adjuster says yes");
    await page.wait(30000);
    await page.click("[data-stop]");
    page.$("#iv-ans").value = "The adjuster says yes, always.";
    await page.click("[data-rec]");
    await page.wait(9000);
    await end(page);
    assert.equal(page.$("#iv-ans").value, "The adjuster says yes, always.");
    assert.equal(words(page.$("#iv-ans-h")), hint);
    await page.click("[data-submit]");
    assert.deepEqual(page.sent("/judge")[0].delivery, { durationMs: 30000, words: 5, wpm: 10, fillerCount: 0, fillerRate: 0, mode: "speech" });
  }
});

test("AC-IV-KEEP: a typed answer survives a silent recording and is still sent as typed", async () => {
  const page = await open();
  await page.write("Typed first.");
  await page.click("[data-rec]");
  await page.wait(9000);
  await page.click("[data-stop]");
  assert.equal(page.$("#iv-ans").value, "Typed first.");
  await page.click("[data-submit]");
  assert.deepEqual([page.sent("/judge")[0].delivery.mode, page.sent("/judge")[0].delivery.durationMs], ["typed", null]);
});

test("AC-IV-KEEP: the hint and the record button use the same words", async () => {
  const page = await open();
  await page.click("[data-type]");
  assert.equal(words(page.$("[data-rec]")), "Record instead");
  await page.click("[data-rec]");
  await page.click("[data-stop]");
  assert.equal(words(page.$("#iv-ans-h")), "Nothing was picked up. Type your answer, or record again.");
  assert.equal(words(page.$("[data-rec]")), "Record again");
});

test("AC-IV-KEEP: Record stops the question being read, and it can be read again after", async () => {
  const page = await open(), bars = () => page.$(".ivd .ivq-bars").hasAttribute("data-on");
  await page.wait(500);
  assert.ok(page.window.speechSynthesis.speaking && bars());
  await page.click("[data-rec]");
  assert.ok(!page.window.speechSynthesis.speaking, "the microphone doesn't hear the question");
  await page.wait(500);
  assert.ok(!bars());
  await page.click("[data-stop]");
  await page.click("#iv-say");
  await page.wait(500);
  assert.ok(bars(), "the bars still follow the voice");
});

test("AC-IV-KEEP: holding Enter presses a button once and types no blank lines", async () => {
  const page = await open();
  page.$("[data-rec]").focus();
  await page.hold(6);
  assert.ok(page.shown("[data-stop]"), "still recording");
  page.window.hear("the adjuster");
  await page.hold(6);
  assert.equal(page.$("#iv-ans").value, "the adjuster");
  page.$("#iv-ans").focus();
  await page.hold(2);
  assert.equal(page.$("#iv-ans").value, "the adjuster\n\n\n", "Enter held in the box itself still types");
});

test("AC-IV-KEEP: pressing Submit twice sends an answer once, the last one too, and an empty one is never sent", async () => {
  const page = await open();
  await page.write("   ");
  await page.click("[data-submit]");
  assert.equal(words(page.$("#iv-ans-h")), "Write or record an answer first.");
  assert.equal(page.sent("/judge").length, 0);
  for (let i = 1; i <= 10; i++) {
    if (!page.shown("#iv-ans")) await page.click("[data-type]");
    page.$("#iv-ans").value = `Answer ${i}.`;
    const press = page.$("[data-submit]");
    press.click();
    press.click();
    await page.tick();
  }
  assert.deepEqual(page.sent("/judge").map((b) => b.questionId), SCORES.map((_, i) => `q${i + 1}`));
  assert.equal(page.sent("/interview/finish").length, 1);
});

test("AC-IV-KEEP: grading that lands while you write leaves your words alone", async () => {
  const page = await open({ judge: (n) => (n === 1 ? "hold" : "") });
  await page.answer("Answer 1.");
  await page.write("half an answer");
  const box = page.$("#iv-ans");
  await page.release("q1");
  await page.wait(3000);
  assert.ok(page.$("#iv-ans") === box, "the same box");
  assert.equal(box.value, "half an answer");
});

test("AC-IV-KEEP: a question is read when it opens, again on Read it aloud, and stops on Submit", async () => {
  const page = await open();
  assert.deepEqual([...page.window.aloud], ["Sample prompt 1?"]);
  await page.click("#iv-say");
  assert.deepEqual([...page.window.aloud], ["Sample prompt 1?", "Sample prompt 1?"]);
  await page.wait(500);
  const bars = () => page.$(".ivd .ivq-bars").hasAttribute("data-on");
  assert.ok(bars(), "the bars move while it is read");
  page.window.speechSynthesis.speaking = false;
  await page.wait(500);
  assert.ok(!bars(), "and rest when the voice stops");
  await page.click("#iv-say");
  for (let i = 1; i <= 10; i++) await page.answer(`Answer ${i}.`);
  assert.ok(!page.window.speechSynthesis.speaking, "nothing is read over the wait or the results");
});

// Late scoring. A question is "wait" (its grade is still coming), null (every late try failed) or its score.
// The graded nine average 68 and the wait counted as 0 makes 62, both Benchmark; no single answer has that band or those numbers.
const WAITING = [95, 35, 95, 35, "wait", 35, 95, 35, 95, 95];
const withFifth = (x) => WAITING.map((v, i) => (i === 4 ? x : v));
const later = (n) => (n === 5 ? "later" : "");
const GIVEAWAY = /\b(5[789]|6[0-9])\b|Benchmark|of 100|\/ 100|best today/i;
function reply(scores, more = {}) {
  const waits = scores.filter((v) => v === "wait").length, got = scores.filter((v) => typeof v === "number");
  return { ok: true, interviewScore: waits || !got.length ? null : Math.round(got.reduce((a, b) => a + b, 0) / got.length), ...(waits ? { pendingCount: waits } : {}), personalBestToday: false, rankToday: null,
    overall: { summary: waits ? "Waiting for grades." : "Clear overall.", topStrengths: waits ? [] : ["Named the owner"], focusAreas: waits ? [] : ["Timeouts"], softSkills: waits ? "" : "Steady pace." },
    perQuestion: scores.map((v, i) => ({ questionId: `q${i + 1}`, idx: i, prompt: `Sample prompt ${i + 1}?`, score: typeof v === "number" ? v : null, ...(v === "wait" ? { pending: true } : {}),
      strengths: typeof v === "number" ? [`Worked ${i + 1}.`] : [], improvements: typeof v === "number" ? [`Improve ${i + 1}.`] : [], delivery: typeof v === "number" ? `Delivery ${i + 1}.` : "" })), ...more };
}
const CHECK = "#ivr-check";
async function results(replies, more = {}) {
  const page = await open({ judge: later, finish: (n) => replies[Math.min(n, replies.length) - 1], ...more });
  await page.answerAll();
  assert.equal(page.screen(), "results");
  page.view = () => picture(page.$(".ivr"));
  page.deck = () => picture(page.$(".ivr .ivd")).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  page.weeks = () => page.$$(".ivr-rows ~ ul li").map(words);
  page.pdf = async () => { page.window.pdfText.length = 0; page.window.pdfBars.length = 0; await page.click("#iv-dl"); return [...page.window.pdfText].join(" | "); };
  page.scoreBar = () => [...page.window.pdfBars].filter((h) => h === 7).length;
  return page;
}

for (const [kind, general, weeks] of [["one week", false, ["Week 3, 10 questions: Pending"]], ["mixed weeks", true, ["Week 3, 9 questions: Pending", "General, 1 question: 95, Client-ready"]]]) {
  for (const [from, more] of [["", {}], [" and the service wrongly sends one", { interviewScore: 68, personalBestToday: true, overall: { summary: "Overall interview score: 68/100 across 10 questions.", topStrengths: ["68 of 100"], focusAreas: [], softSkills: "" } }]]) {
    test(`AC-IV-PENDING: with a grade still coming nothing gives the overall score away, on the page or in the PDF (${kind}${from})`, async () => {
      const page = await results([reply(WAITING, more)], { general });
      assert.doesNotMatch(page.view(), GIVEAWAY);
      assert.equal(words(page.$("#ivr-band")), "Score pending");
      assert.match(page.deck(), /1 answer is still being graded\. It isn’t counted as 0/);
      assert.ok(!page.$(".ivr-score"));
      assert.deepEqual(page.weeks(), weeks);
      const pdf = await page.pdf();
      assert.doesNotMatch(pdf, GIVEAWAY);
      assert.doesNotMatch(pdf, /undefined|null|NaN|Significant gaps/);
      assert.match(pdf, /Score pending/);
      assert.match(pdf, /1 answer is still being graded\. It isn't counted as 0/);
      assert.equal(page.scoreBar(), 0, "no score bar");
      assert.match(pdf, /Week 3, \d+ questions \| Pending/);
    });
  }
}

test("AC-IV-PENDING: the waiting answer opens first and says so, and the grades that are in stay", async () => {
  const page = await results([reply(WAITING)]);
  assert.equal(await page.heard(), "Your results are ready. Your score is pending.");
  assert.equal(words(page.$("#ivr-one-h")), "Question 5, pending");
  assert.match(words(page.$("#ivr-one")), /Not graded yet\. It isn’t counted as 0, and your answer is still here\..*This answer is still being graded\..*Answer 5\./);
  assert.match(words(page.$('[data-q="4"]')), /Pending$/);
  assert.ok(!page.$('[data-q="4"]').querySelector("i"), "no bar");
  assert.match(words(page.$('[data-q="0"]')), /95, Client-ready$/);
  await page.click('[data-q="1"]');
  assert.match(words(page.$("#ivr-one")), /^Question 2, 35, Developing.*Improve 2\..*Worked 2\./);
});

test("AC-IV-PENDING: more than one waiting answer is counted in words, and an unflagged count hides every week", async () => {
  const two = [95, "wait", 95, 35, "wait", 35, 95, 35, 95, 95];
  const page = await results([reply(two), reply(WAITING)], { judge: (n) => (n === 2 || n === 5 ? "later" : "") });
  assert.match(page.deck(), /2 answers are still being graded\. They aren’t counted as 0/);
  page.$(CHECK).focus();
  await page.click(CHECK);
  assert.match(page.deck(), /1 answer is still being graded\. It isn’t counted as 0/, "one of the two has landed");
  assert.equal(words(page.$("#ivr-check-msg")), "Not yet. 1 answer is still being graded.");
  assert.match(words(page.$("#ivr-one-h")), /^Question 2, 35, Developing/);
  assert.ok(page.doc.activeElement === page.$(CHECK));
  const vague = await results([reply(withFifth(35), { pendingCount: 1, interviewScore: 65 })]);
  assert.equal(words(vague.$("#ivr-band")), "Score pending");
  assert.doesNotMatch(vague.view(), GIVEAWAY);
  assert.deepEqual(vague.weeks(), ["Week 3, 9 questions: Pending", "General, 1 question: Pending"]);
});

test("AC-IV-PENDING: the page says leaving loses it, promises no message, and never checks by itself", async () => {
  const page = await results([reply(WAITING)]);
  assert.match(words(page.$(".ivr-keep")), /^Keep this page open\. Leaving it or starting another run loses this report/);
  assert.doesNotMatch(page.deck(), /email|notif|we.ll tell|This isn.t saved/i);
  assert.equal(page.$$(".ivr .ivd-on").length, 1, "one solid button");
  assert.ok(page.$(CHECK).matches(".ivd-on"));
  await page.wait(7 * 3600e3);
  assert.equal(page.sent("/interview/finish").length, 1);
  assert.deepEqual([...page.window.saves].filter((key) => key !== "fde_batch"), []);   // which batch the login is in, not the interview
});

test("AC-IV-PENDING: Check for my score asks again for the same interview and shows the score once it lands", async () => {
  const page = await results([reply(WAITING), reply(withFifth(45), { personalBestToday: true })]);
  const when = words(page.$(".ivr-head p"));
  await page.pdf();
  await page.wait(40 * 60e3);
  page.$(CHECK).focus();
  await page.click(CHECK);
  assert.deepEqual(page.sent("/interview/finish"), [{ interviewId: "run-1" }, { interviewId: "run-1" }]);
  assert.equal(page.sent("/judge").length, 11, "no answer is sent again");
  assert.match(page.deck(), /^Benchmark 66 of 100 Your best today\. Benchmark is 60 to 69/);
  assert.match(page.deck(), /Clear overall\..*This isn’t saved\. Save the PDF/);
  assert.ok(!page.$(CHECK) && !page.$(".ivr-gap"));
  assert.equal(await page.heard(), "Your score is in. 66 of 100, Benchmark.");
  assert.ok(page.doc.activeElement === page.$("#ivr-band"), "the focus is on the score");
  assert.equal(words(page.$("#ivr-one-h")), "Question 5, 45, Developing", "the open answer stays open, now graded");
  assert.match(words(page.$("#ivr-one")), /Improve 5\..*Worked 5\..*Delivery 5\./);
  assert.deepEqual(page.weeks(), ["Week 3, 9 questions: 63, Benchmark", "General, 1 question: 95, Client-ready"]);
  assert.equal(words(page.$(".ivr-head p")), when, "the wait for the grade isn't part of the interview");
  const pdf = await page.pdf();
  assert.match(pdf, /\| 66 \| \/ 100 \| Benchmark/);
  assert.doesNotMatch(pdf, /pending/i);
  assert.equal(page.scoreBar(), 10);
});

test("AC-IV-PENDING: a check that finds nothing new says so, keeps the open answer and the focus", async () => {
  const page = await results([reply(WAITING)]);
  await page.click('[data-q="6"]');
  page.$(CHECK).focus();
  await page.click(CHECK);
  assert.equal(words(page.$("#ivr-check-msg")), "Not yet. 1 answer is still being graded.");
  assert.equal(await page.heard(), "Not yet. 1 answer is still being graded.");
  assert.equal(words(page.$("#ivr-band")), "Score pending");
  assert.match(words(page.$("#ivr-one-h")), /^Question 7, /);
  assert.ok(page.doc.activeElement === page.$(CHECK));
  assert.ok(!page.$(CHECK).disabled, "it can be pressed again");
  assert.equal(page.$("#ivr-check-msg").getAttribute("role"), null, "said once, not twice");
});

test("AC-IV-PENDING: pressing twice asks once, and a learner who moved on keeps their place", async () => {
  const page = await results([reply(WAITING), "hold"]);
  const b = page.$(CHECK);
  b.focus(); b.click(); b.click();
  await page.tick();
  assert.ok(b.disabled);
  assert.equal(words(page.$("#ivr-check-msg")), "Checking…");
  assert.equal(page.sent("/interview/finish").length, 2);
  await page.click('[data-q="2"]');
  page.$('[data-q="2"]').focus();
  await page.release("finish");
  assert.ok(page.doc.activeElement === page.$('[data-q="2"]'), "the focus isn't pulled away");
  assert.match(words(page.$("#ivr-one-h")), /^Question 3, /);
});

test("AC-IV-PENDING: a check that lands after the learner went elsewhere changes nothing", async () => {
  const page = await results([reply(WAITING), "hold"]);
  await page.click(CHECK);
  await page.click('.ivr [data-show="lobby"]');
  await page.release("finish");
  assert.equal(page.screen(), "lobby");
  assert.equal(page.$$(".ivr").length, 0);
});

test("AC-IV-PENDING: a check that fails says so, and the next one still works", async () => {
  for (const how of ["fail", "off"]) {
    const page = await results([reply(WAITING), how, reply(withFifth(45))]);
    page.$(CHECK).focus();
    await page.click(CHECK);
    assert.equal(words(page.$("#ivr-check-msg")), "That check didn’t go through, so nothing has changed. Try again in a moment.");
    assert.equal(await page.heard(), "That check didn’t go through, so nothing has changed. Try again in a moment.");
    assert.ok(page.doc.activeElement === page.$(CHECK));
    await page.click(CHECK);
    assert.match(page.deck(), /66 of 100/);
  }
});

test("AC-IV-PENDING: once the interview is gone from the service the page says so and stops offering the check", async () => {
  const page = await results([reply(WAITING), { status: 404, body: { ok: false, error: "interview_not_found" } }]);
  page.$(CHECK).focus();
  await page.click(CHECK);
  assert.ok(!page.$(CHECK));
  assert.match(page.deck(), /^Score pending Your score can’t be fetched here any more\. At the last check, 1 answer was still being graded\./);
  assert.match(await page.heard(), /^Your score can’t be fetched here any more\./);
  assert.ok(page.doc.activeElement === page.$("#ivr-band"));
  assert.doesNotMatch(page.view(), GIVEAWAY);
  assert.equal(page.$$(".ivr .ivd-on").length, 1);
  assert.match(words(page.$("#ivr-one")), /^Question 5, pending.*It was still being graded at the last check\./, "the feedback is still here");
  assert.doesNotMatch(await page.pdf(), GIVEAWAY);
});

test("AC-IV-PENDING: a finish that lost track of a saved answer still shows no overall score", async () => {
  const lost = reply(withFifth(0));
  Object.assign(lost.perQuestion[4], { strengths: [], improvements: ["Not answered."], delivery: "" });
  const page = await results([lost, reply(withFifth(45))]);
  assert.equal(words(page.$("#ivr-band")), "Score pending");
  assert.doesNotMatch(page.view(), GIVEAWAY);
  assert.doesNotMatch(await page.pdf(), GIVEAWAY);
  await page.click(CHECK);
  assert.match(page.deck(), /66 of 100/);
});

test("AC-IV-SETTLED: when every late try failed, the score is the average of the rest and says how many", async () => {
  const page = await results([reply(WAITING), reply(withFifth(null))]);
  await page.click(CHECK);
  assert.match(page.deck(), /^Benchmark 68 of 100/);
  const note = "1 answer couldn’t be graded, so it isn’t counted. This score is from 9 of 10 questions.";
  assert.equal(words(page.$(".ivr-gap")), note);
  assert.match(words(page.$('[data-q="4"]')), /Not scored$/);
  assert.ok(!page.$('[data-q="4"]').querySelector("i"));
  assert.match(words(page.$("#ivr-one")), /^Question 5, not scored.*It isn’t counted\./);
  assert.doesNotMatch(page.view(), /counted as 0|counts? as 0/);
  assert.deepEqual(page.weeks(), ["Week 3, 8 of 9 questions: 65, Benchmark", "General, 1 question: 95, Client-ready"]);
  const pdf = await page.pdf();
  assert.ok(pdf.includes(note.replace(/’/g, "'")));
  assert.match(pdf, /\| 68 \| \/ 100/);
  assert.doesNotMatch(pdf, /counted as 0|null|pending/i);
});

test("AC-IV-SETTLED: when nothing could be graded there is no score, and the page says why", async () => {
  const page = await results([reply(["wait", "wait"]), reply([null, null])], { total: 2, judge: () => "later" });
  await page.click(CHECK);
  assert.match(page.deck(), /^No score this time None of your answers could be graded, so there’s nothing to average\. This doesn’t count as 0\./);
  assert.equal(await page.heard(), "Grading has finished. No score this time.");
  assert.doesNotMatch(page.view(), /of 100|Significant gaps|None this time/);
  assert.deepEqual(page.weeks(), ["Week 3, 2 questions: Not scored"]);
  assert.ok(!page.$(CHECK));
  const pdf = await page.pdf();
  assert.match(pdf, /No score this time/);
  assert.doesNotMatch(pdf, /\/ 100|Significant gaps|null/);
  assert.equal(page.scoreBar(), 0);
});

test("AC-IV-SETTLED: a late grade of 0 is a real score", async () => {
  const bare = reply(withFifth(0));
  Object.assign(bare.perQuestion[4], { strengths: [], improvements: [], delivery: "" });
  for (const [why, judge, replies] of [["its notes came with it", (n) => (n === 5 ? "off" : ""), [reply(withFifth(0))]], ["/judge said it was saved", later, [bare]], ["the page saw it pending", (n) => (n === 5 ? "off" : ""), [reply(WAITING), bare]]]) {
    const page = await results(replies, { judge });
    if (page.$(CHECK)) await page.click(CHECK);
    assert.match(words(page.$('[data-q="4"]')), /0, Significant gaps$/, why);
    assert.ok(!page.$(".ivr-gap"), why);
    assert.match(page.deck(), /62 of 100/, why);
  }
});

test("AC-IV-SETTLED: a service without late scoring reads as it does today, in the PDF too", async () => {
  const today = reply(withFifth(0), { interviewScore: 78 });
  Object.assign(today.perQuestion[4], { strengths: [], improvements: ["Not answered."], delivery: "" });
  const page = await results([today], { judge: (n) => (n === 5 ? "fail" : "") });
  assert.equal(words(page.$(".ivr-gap")), "1 answer couldn’t be scored. It counts as 0 in the score.");
  assert.match(page.deck(), /^Strong 78 of 100/);
  assert.ok(!page.$(CHECK));
  assert.match(await page.pdf(), /It counted as 0\. Your answer is still below\./);
});

// What the wait says when /judge saved the answer to grade later.
const LATE = [
  ["the last is being graded", 10, (n) => later(n) || once(10)(n), wait, FINAL, "8 of 10 are graded. 1 answer will be graded later.", "now next next"],
  ["the rest are in", 10, later, wait, SCORE, "1 answer will be graded later, so your score will show as pending. The rest are in.", "done now next"],
  ["one failed for good too", 10, (n) => later(n) || lose(4)(n), wait, SCORE, "1 answer couldn’t be graded. 1 answer will be graded later, so your score will show as pending. The rest are in.", "done now next"],
  ["all of them will be graded later", 2, () => "later", wait, SCORE, "2 answers will be graded later, so your score will show as pending.", "next now next"],
  ["the results didn't come back", 10, later, miss, GONE, `Your answers are in. 1 answer will be graded later. The overall score is missing too. ${AGAIN}`, "done bad next"],
];
for (const [name, total, judge, finish, heading, line, stages] of LATE) {
  test(`AC-IV-PENDING: the wait never calls a saved answer ungradable when ${name}`, async () => {
    const page = await open({ total, judge, finish });
    await page.answerAll();
    assert.deepEqual([words(page.$("#iv-s-h")), words(page.$("#iv-s-msg")), page.stage().slice(1).join(" ")], [heading, line, stages]);
  });
}

test("AC-IV-SETUP: each picked week gets a card of its lessons, and Start sits in the settings", async () => {
  const page = await open({ week: 3, stay: true });
  const cards = () => page.$$(".ivp-topic:not(.ivp-more-wk)").map((c) => [words(c.querySelector("h4")), c.querySelectorAll("li").length]);
  assert.deepEqual(cards(), [["Week 3", 5]]);
  await page.click('[data-week="1"]');
  assert.deepEqual(cards(), [["Week 1", 5], ["Week 3", 5]], "a card each, in week order");
  assert.ok(page.$("#iv-start").closest(".iv-panel").querySelector("#ivp-count"), "Start is in the same panel as the settings");
});

test("AC-IV-SETUP: Cumulative says how much comes from the weeks not picked, and takes it back when it is off", async () => {
  const page = await open({ week: 3, stay: true }), hint = () => words(page.$("#ivp-cum-h"));
  await page.click("#ivp-cum");
  assert.match(hint(), /^About 40% of your questions come from Weeks 1 and 2\./);
  await page.click('[data-week="1"]');
  assert.match(hint(), /^About 20% of your questions come from Week 2\./);
  await page.click('[data-week="2"]');
  assert.match(hint(), /nothing earlier to add/);
  await page.click("#ivp-cum");
  assert.equal(hint(), "Also draw from earlier weeks\u2019 material.");
});
