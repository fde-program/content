"use strict";
/* Cert practice on next/certifications.html: the Google Cloud Professional Agentic Architect block, the practice
   questions, the weekly cert review and its link on the curriculum page, and the cloud switch following the learner's
   cloud pick (localStorage "fde_cloud_path"). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Document } = require("./support/page-model.cjs");

const dir = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const page = () => new Document(read("certifications.html"));
const all = (doc, sel) => doc.querySelectorAll(sel);
const text = (n) => n.textContent.replace(/\s+/g, " ").trim();
// Official sources a cloud-specific question may cite.
const FIRST_PARTY = new Set(["docs.aws.amazon.com", "docs.cloud.google.com", "cloud.google.com", "adk.dev", "a2a-protocol.org"]);

test("AC-CERT-1: the Google Cloud certification is the Professional Agentic Architect, its five sections mapped to lessons", () => {
  const doc = page();
  const card = doc.querySelector('article[data-cert="pca"]');
  assert.ok(card, "the Professional Agentic Architect card");
  assert.equal(card.getAttribute("data-col"), "gcp");
  assert.equal(text(card.querySelector("h3")), "Google Cloud Professional Agentic Architect");
  const hrefs = all(card, "a[target=_blank]").map((a) => a.getAttribute("href"));
  assert.ok(hrefs.includes("https://cloud.google.com/learn/certification/agentic-architect"), "official certification page");
  assert.ok(hrefs.includes("https://services.google.com/fh/files/misc/professional_agentic_architect_exam_guide_english.pdf"), "official exam guide");
  const doms = all(card, ".rd-dom");
  assert.deepEqual(doms.map((d) => text(d.querySelector(".rd-dom-t"))), [
    "Building agents using low-code tools", "Using coding agents for application development", "Developing custom agents",
    "Evaluating and deploying agentic workflows", "Securing and governing agentic workflows"]);
  assert.deepEqual(doms.map((d) => (text(d.querySelector(".rd-dom-m")).match(/About (\d+)%/) || [])[1]), ["13", "17", "33", "22", "15"]);
  const ids = [];
  for (const d of doms) for (const li of all(d, ".rd-objs li")) {
    ids.push(text(li.querySelector(".rd-obj-id")));
    assert.ok(all(li, "a").length >= 1, "each objective names at least one lesson: " + text(li));
  }
  assert.deepEqual(ids, ["1.1", "1.2", "2.1", "2.2", "3.1", "3.2", "3.3", "4.1", "4.2", "5.1", "5.2"]);
  const html = read("certifications.html");
  assert.doesNotMatch(html, /generative-ai-leader|Generative AI Leader/, "the Generative AI Leader link is gone");
  assert.doesNotMatch(html, /Aligned to Google&#x27;s AI Professional Certificate/, "the old Google alignment is gone");
  const adj = all(doc, "#cert-adjacent a").map(text);
  assert.ok(adj.includes("Google AI Professional Certificate"), "the old Google certificate stays as an optional credential");
  // The AWS card is unchanged: AIP-C01 with its official guide.
  assert.ok(html.includes("https://docs.aws.amazon.com/aws-certification/latest/ai-professional-01/ai-professional-01.html"));
});

test("AC-CERT-2: practice questions are ours, each tagged shared core or one cloud, with an answer and an explanation", () => {
  const doc = page();
  const step = doc.getElementById("step-practice");
  assert.ok(step, "the Practice questions step");
  assert.match(text(step.querySelector(".rd-lede")), /written for this program/);
  assert.match(text(step.querySelector(".rd-lede")), /not copied from exam dumps or prep sites/);
  const qs = all(step, "article.cp-q");
  assert.equal(qs.length, 12);
  const count = { core: 0, aws: 0, gcp: 0 };
  qs.forEach((q, i) => {
    assert.equal(q.id, "q" + (i + 1));
    const tag = q.getAttribute("data-tag");
    assert.ok(tag in count, q.id + " tag");
    count[tag]++;
    // Core questions show for every cloud; cloud questions hide on the other cloud's path.
    assert.equal(q.getAttribute("data-col"), tag === "core" ? null : tag, q.id + " data-col");
    const opts = all(q, ".cp-opts li");
    assert.equal(opts.length, 4, q.id + " has four options");
    const ans = q.getAttribute("data-answer");
    assert.ok(opts.some((o) => o.getAttribute("data-opt") === ans), q.id + " answer is one of its options");
    const reveal = q.querySelector("details.cp-ans");
    assert.equal(text(reveal.querySelector("summary")), "Show the answer");
    const body = text(reveal.querySelector("p"));
    assert.ok(body.startsWith(ans + "."), q.id + " answer starts with its letter");
    assert.ok(body.length > 80, q.id + " has a short explanation");
    const src = text(reveal.querySelector(".cp-src"));
    if (tag !== "gcp") assert.match(src, /AWS exam guide task \d/, q.id + " maps to an AWS task");
    if (tag !== "aws") assert.match(src, /Google exam guide section \d/, q.id + " maps to a Google section");
    assert.match(src, /Goes with Week \d+, Day \d/, q.id + " names the lesson");
    if (tag !== "core") {
      const cite = all(reveal, ".cp-src a[target=_blank]").map((a) => new URL(a.getAttribute("href")));
      assert.ok(cite.some((u) => u.protocol === "https:" && FIRST_PARTY.has(u.hostname)), q.id + " cites an official source");
    }
  });
  assert.deepEqual(count, { core: 6, aws: 3, gcp: 3 });
});

test("AC-CERT-3: the weekly cert review for Week 1 has a shared core part and a part for each cloud", () => {
  const doc = page();
  const wk = doc.getElementById("review-w1");
  assert.ok(wk && wk.closest("#step-review"), "Week 1 review inside the Weekly cert review step");
  assert.match(text(doc.getElementById("step-review").querySelector(".rd-lede")), /steady review, not a cram/);
  assert.match(text(wk.querySelector(".cp-time")), /About 20 minutes/);
  const parts = all(wk, ".cp-part").map(text);
  assert.deepEqual(parts, ["Shared core", "AWS part", "Google Cloud part"]);
  assert.equal(wk.querySelector('[data-col="aws"]').querySelector(".cp-part").textContent, "AWS part");
  assert.equal(wk.querySelector('[data-col="gcp"]').querySelector(".cp-part").textContent, "Google Cloud part");
  const core = wk.querySelector(".cp-tasks");
  const hrefs = all(core, "a").map((a) => a.getAttribute("href"));
  assert.ok(hrefs.includes("w01d1.html") && hrefs.includes("w01d5.html"), "tied to Week 1 lessons");
  for (const a of all(wk, 'a[href^="#q"]')) assert.ok(doc.getElementById(a.getAttribute("href").slice(1)), "practice link resolves: " + a.getAttribute("href"));
  // Later weeks are not written yet.
  assert.equal(all(doc, "[id^=review-w]").length, 1);
});

test("AC-CERT-4: the curriculum page links the cert review for each open week that has one", () => {
  const hub = read("hub.js");
  const weeks = JSON.parse(hub.match(/var CERT_REVIEW_WEEKS = (\[[^\]]*\]);/)[1]);
  assert.deepEqual(weeks, [1]);
  const doc = page();
  for (const w of weeks) assert.ok(doc.getElementById("review-w" + w), "certifications.html has #review-w" + w);
  assert.match(hub, /\+ note\(wk\.w, isOpen\) \+/);
  const fn = hub.match(/function note\(w, isOpen\) \{[\s\S]*?\n  \}/)[0];
  const note = vm.runInNewContext("var CERT_REVIEW_WEEKS = [1];" + fn + "; note", {});
  assert.equal(note(1, true), '<p class="mat-note"><a class="mat-cert" href="certifications.html#review-w1">Cert review: about 20 minutes</a></p>');
  assert.equal(note(2, true), "");
  assert.equal(note(1, false), '<p class="mat-note">This week opens soon. Its days are listed so you can see what is coming.</p>');
});

test("AC-CERT-5: the cloud switch starts on the learner's cloud pick, and the tabs reach every step in order", () => {
  const js = read("reading.js");
  const chunk = js.slice(js.indexOf("// The learner's cloud pick"), js.indexOf("/* ---------------------------------------------------------------- atlas map */"));
  function run({ stored, query = "", old = "" }) {
    const store = new Map(stored ? [["fde_cloud_path", stored]] : []);
    const radios = ["aws", "gcp", "both"].map((v) => ({ name: "cloud", value: v, checked: false }));
    const listeners = {};
    const sw = { addEventListener: (t, f) => { listeners["sw:" + t] = f; } };
    const attrs = {};
    const events = [];
    const ctx = {
      location: { search: query },
      URLSearchParams,
      localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
      document: {
        querySelector: (s) => (s === "[data-cloud-switch]" ? sw : null),
        documentElement: { setAttribute: (k, v) => { attrs[k] = v; } },
        addEventListener: (t, f) => { listeners["doc:" + t] = f; },
        dispatchEvent: (e) => events.push(e),
      },
      window: { addEventListener: (t, f) => { listeners["win:" + t] = f; } },
      CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
      $$: () => radios, say: () => {}, get: (k, fb) => (k === "cloud" && old ? old : fb), set: () => {},
    };
    vm.runInNewContext(chunk + "\ninitCloud();", ctx);
    return { attrs, radios, listeners, store, events };
  }
  assert.equal(run({}).attrs["data-cloud"], "aws", "no pick: AWS");
  assert.equal(run({ stored: "gcp" }).attrs["data-cloud"], "gcp", "the learner picked Google Cloud");
  assert.equal(run({ stored: "gcp", query: "?cloud=aws" }).attrs["data-cloud"], "aws", "?cloud= wins for one visit");
  assert.equal(run({ old: "both" }).attrs["data-cloud"], "both", "the page's own older pick still counts");
  const r = run({ stored: "aws" });
  r.listeners["doc:fde-cloud-path-change"]({ detail: { path: "gcp" } });
  assert.equal(r.attrs["data-cloud"], "gcp", "a pick in the avatar menu follows on the page");
  r.listeners["sw:change"]({ target: { name: "cloud", value: "both" } });
  assert.equal(r.store.get("fde_cloud_path"), "both", "a pick here is shared with the lessons");
  assert.equal(r.events[0].type, "fde-cloud-path-change");

  const doc = page();
  const stepIds = (node) => all(node, "[id]").map((s) => s.id).filter((id) => id.startsWith("step-"));
  const steps = stepIds(doc);
  assert.deepEqual(steps, ["step-practice", "step-review", "step-certs", "step-adjacent", "step-lessons", "step-how", "step-project", "step-handover"], "every step the page had");
  const tabs = all(doc, ".cc-tabs a");
  assert.deepEqual(tabs.map(text), ["This week", "Practice questions", "Exam map", "Lessons", "How the paths work"]);
  const views = tabs.map((a) => doc.getElementById(a.getAttribute("href").slice(1)).closest(".cc-view"));
  assert.deepEqual(views.flatMap(stepIds), steps, "the tabs, in order, hold every step");
});
