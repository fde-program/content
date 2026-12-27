"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openPage, ROOT, SERVICE } = require("./support/page-model.cjs");

const SCRIPTS = ["data.js", "pages.js", "shell.js", "learner.js", "open-weeks.js", "topnav.js"];
const LEARNER = { name: "Avery Quinn", role: "learner" };
const UNREAD = { chat: 2, email: 1, lead: { name: "Dana Okafor" }, client: { name: "Juniper Vale" } };

const open = (page, options) => openPage(`next/${page}`, { run: SCRIPTS, ...options });
const service = (unread) => (route) => (route === "/leads/unread" ? unread : undefined);
const clean = (node) => node.textContent.replace(/\s+/g, " ").trim();
const button = (page, menu) => page.doc.querySelector(`.nav-trigger[data-menu="${menu}"]`);
const menu = (page, name) => page.doc.getElementById(`tn-${name}`);
const links = (node) => node.querySelectorAll("a").map((link) => link.href);
const names = (node) => node.querySelectorAll("a").map((link) => clean(link.querySelector("b") || link));
const openMenus = (page) => ["res", "client", "sheet"].filter((name) => !menu(page, name).hidden);

test("Resources lists the program's pages, and every link opens a page that exists", async () => {
  const page = await open("index.html");
  const listed = links(menu(page, "res")).filter((href) => href !== "index.html#resources").map((href) => href.replace(/^(certifications\.html)#.*/, "$1"));
  const known = page.window.PAGES.map((entry) => entry.file);
  for (const href of listed) {
    assert.ok(known.includes(href), `${href} is a page of the site`);
    assert.ok(fs.existsSync(path.join(ROOT, "next", href)), `${href} exists`);
  }
  const onTheHub = page.doc.querySelectorAll(".more-list a").map((link) => link.href).filter((href) => !href.startsWith("client-lead.html"));
  assert.ok(onTheHub.length > 0);
  for (const href of onTheHub) assert.ok(listed.includes(href), `${href} is on the curriculum page, so it is in the menu`);
});

test("one menu is open at a time, and Escape, a second click or a click elsewhere closes it", async () => {
  const page = await open("index.html");
  assert.deepEqual(openMenus(page), []);
  button(page, "res").click();
  assert.deepEqual(openMenus(page), ["res"]);
  assert.equal(button(page, "res").getAttribute("aria-expanded"), "true");
  button(page, "client").click();
  assert.deepEqual(openMenus(page), ["client"]);
  assert.equal(button(page, "res").getAttribute("aria-expanded"), "false");
  page.press("Escape");
  assert.deepEqual(openMenus(page), []);
  assert.equal(page.doc.activeElement, button(page, "client"), "focus returns to the button");
  button(page, "res").click();
  button(page, "res").click();
  assert.deepEqual(openMenus(page), []);
  button(page, "res").click();
  page.doc.dispatch("click", { target: page.doc.getElementById("main") });
  assert.deepEqual(openMenus(page), []);
});

test("AC-MENU-1: Tab goes from an open menu's button into its links, back with Shift, and out past the last one", async () => {
  const page = await open("index.html");
  const client = button(page, "client");
  const items = menu(page, "client").querySelectorAll("a");
  client.focus();
  client.click();
  page.press("Tab");
  assert.equal(page.doc.activeElement, items[0]);
  page.press("Tab", { shiftKey: true });
  assert.equal(page.doc.activeElement, client);
  items[items.length - 1].focus();
  page.press("Tab");
  assert.deepEqual(openMenus(page), []);
  assert.equal(page.doc.activeElement, client, "the browser's own Tab then moves on from the button");
});

test("signed out, the Client menu works and nothing is fetched, even with an old session left behind", async () => {
  const page = await open("index.html", { stored: { fde_session: "left-over" }, answer: service(UNREAD) });
  assert.deepEqual(names(menu(page, "client")), ["Chat", "Email", "This week's ask", "How their system works"]);
  assert.deepEqual(links(menu(page, "client")), ["client-lead.html#chat", "client-lead.html#email", "client-lead.html#requirements", "client-lead.html#architecture"]);
  assert.equal(clean(button(page, "client")), "Client");
  assert.deepEqual(page.requests, []);
});

test("signed in, the Client menu names the lead and reads out what is new", async () => {
  const page = await open("news.html", { identity: LEARNER, answer: service(UNREAD) });
  assert.deepEqual(page.requests.map((request) => request.url), [`${SERVICE}/leads/unread`]);
  assert.equal(page.requests[0].init.headers.Authorization, "Bearer synthetic-session");
  assert.match(clean(menu(page, "client")), /Dana Okafor ?Your client lead, Juniper Vale/);
  assert.match(clean(button(page, "client")), /, 3 new$/);
  assert.match(clean(menu(page, "client")), /, 2 new.*, 1 new/);
  assert.deepEqual(menu(page, "client").querySelectorAll(".nm-new").map((node) => [node.hidden, clean(node)]), [[false, ", 2 new"], [false, ", 1 new"]], "the rows show what is new in words");
});

test("reading the messages clears what is new", async () => {
  let unread = UNREAD;
  const page = await open("news.html", { identity: LEARNER, answer: (route) => service(unread)(route) });
  assert.match(clean(button(page, "client")), /3 new/);
  unread = { ...UNREAD, chat: 0, email: 0 };
  page.doc.dispatch("fde-lead-seen");
  await page.settle();
  assert.equal(clean(button(page, "client")), "Client");
  assert.ok(menu(page, "client").querySelectorAll(".nm-new").every((node) => node.hidden));
});

test("with the service down, the Client menu keeps its links and claims nothing is new", async () => {
  const page = await open("news.html", { identity: LEARNER });
  assert.equal(page.requests.length, 1);
  assert.equal(clean(button(page, "client")), "Client");
  assert.deepEqual(names(menu(page, "client")), ["Chat", "Email", "This week's ask", "How their system works"]);
});

test("a QC auditor sees the brief and the reading, not the lead chat or the practice interview", async () => {
  const page = await open("index.html", { identity: { name: "QC Test", role: "qc" }, answer: service(UNREAD) });
  assert.deepEqual(links(menu(page, "client")), ["client-lead.html#requirements", "client-lead.html#architecture"]);
  assert.ok(!links(menu(page, "res")).includes("ai-interview.html"));
  assert.ok(links(menu(page, "res")).includes("system-design.html"));
  assert.deepEqual(page.requests, []);
  const learner = await open("index.html", { identity: LEARNER });
  assert.ok(links(menu(learner, "res")).includes("ai-interview.html"));
});

test("the bar marks where you are, in the menus and on a phone", async () => {
  const marked = (page) => page.doc.querySelectorAll(".nav-trigger.is-current").map(clean);
  const inSheet = (page) => menu(page, "sheet").querySelectorAll('[aria-current="page"]').map(clean);
  const [hub, news, design, lead] = await Promise.all(["index.html", "news.html", "system-design.html", "client-lead.html"].map((file) => open(file)));
  assert.deepEqual([marked(hub), inSheet(hub)], [[], ["Curriculum"]]);
  assert.deepEqual([marked(news), inSheet(news)], [[], ["News"]]);
  assert.deepEqual(marked(design), ["Resources"]);
  assert.deepEqual(marked(lead), ["Client"]);
});

test("on a phone, one button opens every link and the chat button opens the client's", async () => {
  const page = await open("index.html", { width: 390, identity: { name: "Trainer Test", role: "trainer" } });
  const sheet = menu(page, "sheet");
  const openSections = () => sheet.querySelectorAll("details").filter((section) => section.open).map((section) => section.dataset.sec);
  page.doc.querySelector(".menu-btn").click();
  assert.deepEqual([openMenus(page), openSections()], [["sheet"], []]);
  for (const href of [...links(page.doc.querySelector(".topnav")), ...links(menu(page, "client"))]) {
    assert.ok(links(sheet).includes(href), `${href} is in the phone menu`);
  }
  assert.ok(names(sheet).includes("Trainer desk"));
  page.press("Escape");
  assert.equal(page.doc.activeElement, page.doc.querySelector(".menu-btn"));
  page.doc.querySelector(".client-icon").click();
  assert.deepEqual([openMenus(page), openSections()], [["sheet"], ["client"]]);
  page.press("Escape");
  assert.equal(page.doc.activeElement, page.doc.querySelector(".client-icon"), "focus returns to the button that opened it");
});
