"use strict";
// The Mindset atlas opens on a row of videos to watch first. The page carries the one public talk. Any other card comes
// from the reply to a signed-in learner, and only over a link this file is willing to draw.
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage, readRepo, Document } = require("./support/page-model.cjs");

const RUN = ["atlas.js", "data.js", "pages.js", "shell.js", "learner.js", "atlas-watch.js"];
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();
const YT = "https://www.youtube.com/watch?v=Zyw-YA0k3xo";

async function open({ videos, status = 200, signedIn = true } = {}) {
  const page = await openPage("next/atlas.html", {
    run: RUN,
    identity: signedIn ? { role: "learner", name: "Avery Example", code: "SYNTHETIC" } : null,
    webgl: false,
    imports: () => { throw new Error("no map in this test"); },
    answer: (route) => (route === "/me/watch-first" ? (status === 200 ? { ok: true, videos } : { status, body: { ok: false } }) : { ok: true }),
  });
  page.$ = (q) => page.doc.querySelector(q);
  page.$$ = (q) => [...page.doc.querySelectorAll(q)];
  page.cards = () => page.$$("#at-videos .at-video").map((a) => [words(a.querySelector("b")), a.getAttribute("href")]);
  page.asked = () => page.requests.filter((r) => r.url.endsWith("/me/watch-first")).length;
  await page.settle();
  await page.settle();
  return page;
}

test("AC-ATLAS-WATCH: the row is up to three cards, and only the public one is in the page", async () => {
  const doc = new Document(readRepo("next/atlas.html"));
  assert.equal(words(doc.getElementById("at-watch-h")), "Watch this first");
  assert.deepEqual(doc.querySelectorAll("#at-videos .at-video").map((a) => a.getAttribute("href")), [YT], "one card, the public talk");
  const css = readRepo("next/atlas.css");
  assert.match(css, /\.at-videos \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/, "three across");
  assert.match(css, /@media \(max-width: 899px\) \{\s*\.at-videos \{ grid-template-columns: minmax\(0, 1fr\); \}/, "one across on a narrow screen");
  const src = readRepo("next/atlas-watch.js");
  assert.doesNotMatch(src, /localStorage\.setItem|sessionStorage|sendBeacon|innerHTML|insertAdjacentHTML/, "nothing is stored and no markup is written");
  assert.doesNotMatch(src, /watched it/i, "no button to mark one seen: nothing here keeps that");
  assert.equal((src.match(/fetch\(/g) || []).length, 1, "one read, named by the session alone");
  assert.doesNotMatch(src, /\?id=|learnerId|[?&]week=/);
});

test("AC-ATLAS-WATCH: signed out, nothing is asked for and the one card stands alone", async () => {
  const page = await open({ signedIn: false, videos: [{ title: "Should not show", by: "x", url: YT }] });
  assert.equal(page.asked(), 0);
  assert.equal(page.cards().length, 1);
  assert.equal(words(page.$("#at-watch-h")), "Watch this first");
});

test("AC-ATLAS-WATCH: what the service sends fills the row, in its order, and the heading turns plural", async () => {
  const page = await open({ videos: [{ title: "First video", by: "Trainer A", url: "https://vimeo.com/123456" }, { title: "Second video", by: "Trainer B", url: "https://www.loom.com/share/abc" }] });
  assert.equal(page.asked(), 1);
  assert.deepEqual(page.cards(), [["First video", "https://vimeo.com/123456"], ["Second video", "https://www.loom.com/share/abc"], ["The FDE playbook", YT]]);
  assert.equal(words(page.$("#at-watch-h")), "Watch these first");
  assert.deepEqual(page.$$("#at-videos .at-video").map((a) => a.getAttribute("rel")), ["noopener", "noopener", "noopener"]);
  assert.equal(words(page.$$("#at-videos .at-meta")[0]), "Trainer A");
});

test("AC-ATLAS-WATCH: a link the page won't draw is dropped, and the row never goes past three", async () => {
  const bad = [{ title: "Plain http", url: "http://www.youtube.com/watch?v=a" }, { title: "Another host", url: "https://videos.example.com/a" },
    { title: "", url: "https://vimeo.com/1" }, { title: "No link" }, { title: "Not a link", url: "javascript:alert(1)" }];
  const none = await open({ videos: bad });
  assert.equal(none.cards().length, 1, "every one of these is dropped");
  assert.equal(words(none.$("#at-watch-h")), "Watch this first");
  const many = await open({ videos: [1, 2, 3, 4].map((n) => ({ title: "Video " + n, url: "https://vimeo.com/" + n })) });
  assert.deepEqual(many.cards().map((c) => c[0]), ["Video 1", "Video 2", "The FDE playbook"], "three in all, in the order sent");
  const off = await open({ status: 500 });
  assert.equal(off.cards().length, 1, "a read that fails leaves the page as it was");
});
