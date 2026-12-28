"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { openPage } = require("./support/page-model.cjs");

const SCRIPTS = ["data.js", "pages.js", "shell.js", "learner.js", "open-weeks.js", "topnav.js"];
const open = (page, options) => openPage(`next/${page}`, { run: SCRIPTS, ...options });
const clean = (node) => node.textContent.replace(/\s+/g, " ").trim();
const dialog = (page) => page.doc.querySelector("dialog.pal");
const results = (page) => dialog(page).querySelectorAll('[role="option"]');
const titles = (page) => results(page).map((row) => clean(row.querySelector(".pal-t")));
const key = (page, name) => page.doc.getElementById("pal-input").dispatch("keydown", { key: name });

function search(page, words) {
  page.doc.querySelector("[data-palette-open]").click();
  const box = page.doc.getElementById("pal-input");
  box.value = words;
  box.dispatch("input");
}

test("every page gets the menus, Ask, Feedback and a privacy link, whatever it loads itself", async () => {
  for (const file of ["index.html", "news.html", "w01d1.html"]) {
    const page = await open(file);
    assert.deepEqual(page.doc.querySelectorAll(".topnav .nav-trigger").map(clean), ["Resources", "Client"], file);
    assert.match(clean(page.doc.getElementById("tn-client")), /Chat.*Email.*This week's client ask/, file);
    for (const script of ["next/ask.js", "next/feedback.js"]) assert.ok(page.loaded.includes(script), `${file} loads ${script}`);
    const privacy = page.doc.querySelectorAll(".site-foot a").filter((link) => clean(link) === "Privacy");
    assert.deepEqual(privacy.map((link) => link.href), ["https://site.test/next/privacy.html"], file);
  }
});

test("search opens on every day and page, and narrows as you type", async () => {
  const page = await open("news.html");
  assert.equal(dialog(page).open, false);
  search(page, "");
  assert.equal(dialog(page).open, true);
  assert.equal(results(page).length, 50 + page.window.PAGES.length);
  search(page, "kafka");
  const found = titles(page);
  assert.ok(found.length > 0 && found.length < 50);
  assert.match(found[0], /kafka/i, "a title match comes first");
  assert.equal(clean(page.doc.getElementById("pal-status")), `${found.length} results`);
  search(page, "no such lesson");
  assert.deepEqual(titles(page), []);
  assert.match(clean(dialog(page)), /Nothing matches “no such lesson”/);
});

test("choosing a result goes there: a lesson, a page, or the week of a day with no page yet", async () => {
  const lesson = await open("news.html");
  search(lesson, "week 1 tuesday");
  results(lesson).find((row) => clean(row.querySelector(".pal-where")) === "Week 1, Tue").click();
  assert.equal(lesson.window.location.href, "w01d2.html");

  const byMouse = await open("news.html");
  search(byMouse, "privacy notice");
  results(byMouse)[0].click();
  assert.equal(byMouse.window.location.href, "privacy.html");

  const noPage = await open("news.html");
  noPage.window.PAGES = noPage.window.PAGES.filter((entry) => !entry.file.startsWith("w10"));
  search(noPage, "week 10 monday");
  key(noPage, "Enter");
  assert.equal(noPage.window.location.href, "index.html#week-10");
});

test("the arrow keys move through the results", async () => {
  const page = await open("news.html");
  search(page, "rag");
  const picked = () => results(page).findIndex((row) => row.getAttribute("aria-selected") === "true");
  const last = results(page).length - 1;
  assert.equal(picked(), 0);
  key(page, "ArrowDown");
  assert.equal(picked(), 1);
  key(page, "ArrowUp");
  key(page, "ArrowUp");
  assert.equal(picked(), last, "up from the first wraps to the last");
});

test("the slash key opens search, except while typing, and closing returns to where you were", async () => {
  const page = await open("news.html");
  const field = page.doc.createElement("textarea");
  page.doc.body.appendChild(field);
  page.press("/", { target: field });
  assert.equal(dialog(page).open, false);
  const link = page.doc.querySelector(".brand");
  link.focus();
  page.press("/", { target: link });
  assert.equal(dialog(page).open, true);
  dialog(page).dispatch("cancel");
  assert.equal(dialog(page).open, false);
  assert.equal(page.doc.activeElement, link);
});

test("search shows how far each day is; 80% counts as done", async () => {
  const store = { days: { w01d2: "in-progress", w01d3: "in-progress" }, lesson: { w01d2: { pct: 80 }, w01d3: { pct: 79 } } };
  const page = await open("news.html", { stored: { "fde-d:v1": JSON.stringify(store) } });
  search(page, "week 1");
  const state = (day) => {
    const title = page.window.WEEKS[0].days[day - 1].t;
    return clean(results(page).find((row) => clean(row.querySelector(".pal-t")) === title).querySelector(".pal-st"));
  };
  assert.deepEqual([2, 3, 4].map(state), ["Done", "In progress", ""]);
});

test("the theme follows the system until the learner picks one, and the pick is kept", async () => {
  const label = (page) => page.doc.querySelector("[data-theme-toggle]").getAttribute("aria-label");
  const theme = (page) => page.doc.documentElement.getAttribute("data-theme");
  assert.equal(label(await open("news.html")), "Switch to dark theme");
  const page = await open("news.html", { colorScheme: "dark" });
  assert.equal(label(page), "Switch to light theme");
  page.doc.querySelector("[data-theme-toggle]").click();
  assert.deepEqual([theme(page), label(page)], ["light", "Switch to dark theme"]);
  const picked = page.window.localStorage.getItem("fde-d:theme");
  const next = await open("index.html", { colorScheme: "dark", stored: { "fde-d:theme": picked } });
  assert.deepEqual([theme(next), label(next)], ["light", "Switch to dark theme"]);
});

test("with storage blocked, the page still opens, searches and changes theme", async () => {
  const page = await open("news.html", { stored: "blocked" });
  assert.equal(page.doc.querySelectorAll(".topnav .nav-trigger").length, 2);
  page.doc.querySelector("[data-theme-toggle]").click();
  assert.equal(page.doc.documentElement.getAttribute("data-theme"), "dark");
  search(page, "kafka");
  assert.ok(results(page).length > 0);
});
