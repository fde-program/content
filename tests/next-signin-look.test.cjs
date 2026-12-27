"use strict";
// The sign-in card on the pages in next/, run with the real auth.js and email-signin.js. Every address, code and token is made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openPage, parseStylesheet, readRepo, StyleModel, SERVICE, ROOT } = require("./support/page-model.cjs");

const TOKEN = "ab".repeat(32), EMAIL = "avery@example.com", CODE = "482913";
const SESSION = { ok: true, token: "example-session.sig", name: "Avery Example", role: "learner" };
const refuse = (status, error) => ({ status, body: { ok: false, error } });

async function open({ at = "next/index.html", on = true, routes = {}, ...rest } = {}) {
  const page = await openPage(at, { run: ["auth.js", "email-signin.js"], answer: (route) => (route in routes ? routes[route] : route === "/auth/email/status" ? { on } : { ok: true }), ...rest });
  await page.wait(60); await page.settle();
  const card = () => page.doc.querySelector(".login-card");
  const at$ = (selector) => card().querySelector(selector);
  return { ...page, card, at: at$, key: page.press,
    calls: () => page.requests.filter((r) => /\/auth\//.test(r.url)).map((r) => [r.url.replace(SERVICE, ""), r.init.body ? JSON.parse(r.init.body) : null]),
    async press(selector) { at$(selector).click(); await page.settle(); await page.wait(60); },
    async type(selector, value) { at$(selector).value = value; at$(".lc-go").click(); await page.settle(); await page.wait(60); } };
}
const held = () => { let answer; const promise = new Promise((r) => { answer = r; }); return { promise, answer }; };
const posts = (p, route) => p.calls().filter(([to]) => to === route).length;
const enter = (p, selector) => p.at(selector).dispatch("keydown", { key: "Enter" });
const words = (node) => node.textContent.replace(/\s+/g, " ").trim();

test("AC-SIGNIN-LOOK one solid button, the other way in under it, then the privacy notice", async () => {
  const p = await open();
  assert.equal(words(p.at("h2")), "Sign in");
  assert.ok(p.doc.getElementById(p.doc.querySelector(".login-overlay").getAttribute("aria-labelledby")) === p.at("h2"), "the card is named by the title on show");
  assert.deepEqual(p.card().querySelectorAll("button").map(words), ["Email me a sign-in link", "Use an access code"]);
  assert.equal(p.card().querySelectorAll(".lc-go").length, 1);
  assert.match(p.at(".lc-privacy a").getAttribute("href"), /next\/privacy\.html$/);
  assert.ok(p.card().children.at(-1) === p.at(".lc-privacy"));
  assert.equal(p.card().querySelectorAll("[style]").length, 0);
  await p.press(".lc-alt");
  assert.deepEqual(p.card().querySelectorAll("button").map(words), ["Sign in", "Use my email instead"]);
  assert.equal(words(p.at(".lc-label")), "Access code from your trainer");
  assert.ok(p.doc.activeElement === p.at("#fde-access-code"));
  assert.ok(p.doc.getElementById(p.doc.querySelector(".login-overlay").getAttribute("aria-labelledby")) === p.at("h2"));
});

test("AC-SIGNIN-LOOK the picture of Home is a small background, light and dark, that a phone is never asked to fetch", async () => {
  const css = readRepo("next/learner.css"), at = [...css.matchAll(/signin-home-(light|dark)\.webp/g)];
  assert.deepEqual(at.map((m) => m[1]), ["light", "dark", "dark"], "light, dark by choice, dark by system");
  for (const { index } of at) {
    const before = css.slice(0, index), media = before.slice(before.lastIndexOf("\n@media"));
    assert.match(media, /^\n@media \(min-width: 1000px\)/);
    assert.doesNotMatch(media, /\n\}/, "still inside that block");
  }
  for (const theme of ["light", "dark"]) assert.ok(fs.statSync(path.join(ROOT, `next/media/signin-home-${theme}.webp`)).size < 100_000);
  const p = await open();
  assert.equal(p.doc.querySelectorAll(".login-overlay img").length, 0);
});

test("AC-SIGNIN-STATES email switched off, or no answer, leaves the access code", async () => {
  for (const p of [await open({ on: false }), await open({ routes: { "/auth/email/status": refuse(500, "x") } })]) {
    assert.ok(p.at("#fde-access-code"));
    assert.ok(p.at(".lc-alt") === null);
    assert.equal(p.card().hasAttribute("data-asking"), false);
  }
});

test("AC-SIGNIN-STATES a late answer never swaps a card someone has started on", async () => {
  const started = {
    "a code in the field": (p) => { p.at("#fde-access-code").value = "EXAM"; },
    "a key pressed, field still empty": (p) => p.at("#fde-access-code").dispatch("keydown", { key: "Shift" }),
    "a tap in the card": (p) => p.at("#fde-access-code").dispatch("pointerdown"),
    "a click from a screen reader": (p) => p.at("h2").click(),
    "an empty form sent": (p) => p.at(".lc-go").click(),
  };
  for (const [what, act] of Object.entries(started)) {
    const status = held(), p = await open({ routes: { "/auth/email/status": status.promise } });
    assert.equal(p.card().hasAttribute("data-asking"), true, "the second button's place is kept");
    act(p); await p.settle();
    const field = p.at("#fde-access-code"), typed = field.value, focus = p.doc.activeElement;
    status.answer({ on: true }); await p.settle();
    assert.ok(p.at("#fde-access-code") === field, what);
    assert.equal(field.value, typed);
    assert.ok(p.doc.activeElement === focus, "focus stays put after " + what);
    assert.deepEqual(p.card().querySelectorAll("button").map(words), ["Sign in", "Use my email instead"], what);
    assert.equal(p.card().hasAttribute("data-asking"), false);
  }
  const status = held(), p = await open({ routes: { "/auth/email/status": status.promise } });
  assert.ok(p.doc.activeElement === p.at("#fde-access-code"), "the page put focus there itself");
  status.answer({ on: true }); await p.settle();
  assert.ok(p.at("#es-email"), "and that alone doesn't stop email coming first");
});

test("AC-SIGNIN-STATES a late answer leaves a sign-in that is on its way alone", async () => {
  const status = held(), login = held(), p = await open({ routes: { "/auth/email/status": status.promise, "/auth/login": login.promise } });
  await p.type("#fde-access-code", "EXAMPLE-CODE");
  p.at("#fde-access-code").value = "";
  status.answer({ on: true }); await p.settle();
  assert.ok(p.at("#fde-access-code"));
  login.answer(refuse(401, "bad_code")); await p.settle();
  assert.match(words(p.at(".lc-err")), /^That code wasn’t recognized\./);
});

test("AC-SIGNIN-STATES the second button's kept place goes when email sign-in can't load, or an older copy of it does", async () => {
  let p = await open({ run: ["auth.js"] });
  assert.equal(p.card().hasAttribute("data-asking"), false, "the script failed");
  p = await open({ files: { "email-signin.js": "window.FDEEmailSignin = { offer(card) { window.offered = card; } };" } });
  assert.ok(p.window.offered === p.card());
  assert.equal(p.card().hasAttribute("data-asking"), false, "a copy from before this card never clears it itself");
});

test("AC-SIGNIN-STATES a slow email send changes nothing once the person has gone to their access code", async () => {
  for (const answer of [{ ok: true }, refuse(429, "try_later")]) {
    const start = held(), p = await open({ routes: { "/auth/email/start": start.promise } });
    await p.type("#es-email", EMAIL);
    await p.press(".lc-alt");
    p.at("#fde-access-code").value = "EXAMPLE-CO";
    start.answer(answer); await p.settle(); await p.wait(60);
    assert.equal(p.at("#fde-access-code").value, "EXAMPLE-CO");
    assert.equal(words(p.at(".lc-err")), "");
    assert.ok(p.doc.activeElement === p.at("#fde-access-code"));
  }
});

test("AC-SIGNIN-STATES a slow second try on a dead invite changes nothing once the person has gone to their email", async () => {
  const second = held(), answers = [refuse(400, "bad_invite"), second.promise];
  const p = await open({ hash: "#invite=" + TOKEN, routes: { get "/auth/email/claim"() { return answers.shift(); } } });
  await p.press(".lc-go"); await p.press(".lc-go"); await p.press(".lc-alt");
  second.answer(refuse(400, "bad_invite")); await p.settle();
  assert.deepEqual(p.card().querySelectorAll("button").map(words), ["Email me a sign-in link"]);
  assert.equal(words(p.at(".lc-err")), "");
});

test("AC-SIGNIN-STATES Enter sends from every field, once, and the button is off until the answer", async () => {
  const ways = [
    ["/auth/login", "#fde-access-code", "EXAMPLE-CODE", { on: false }],
    ["/auth/email/start", "#es-email", EMAIL, {}],
    ["/auth/email/verify", "#es-code", CODE, { before: (p) => p.type("#es-email", EMAIL) }],
    ["/auth/email/claim", "#es-invite-code", "EXAMPLE-CODE", { hash: "#invite=" + TOKEN, first: refuse(400, "code_needed"), before: (p) => p.press(".lc-go") }],
  ];
  for (const [route, field, value, { before, first, ...how }] of ways) {
    const answer = held(); let n = 0;
    const p = await open({ ...how, routes: { get [route]() { return first && !n++ ? first : answer.promise; } } });
    if (before) await before(p);
    const had = posts(p, route);
    p.at(field).value = value;
    p.at(field).dispatch("keydown", { key: "a" }); await p.settle();
    assert.equal(posts(p, route), had, "only Enter sends");
    enter(p, field); enter(p, field); await p.settle(); enter(p, field); await p.settle();
    assert.equal(posts(p, route), had + 1, route + " is asked once");
    assert.equal(p.at(".lc-go").disabled, true);
    answer.answer(refuse(429, "try_later")); await p.settle();
    assert.equal(p.at(".lc-go").disabled, false);
    assert.equal(p.at(field).value, value, "what was typed stays");
    enter(p, field); await p.settle();
    assert.equal(posts(p, route), had + 2, "and a new press after the answer sends again");
  }
});

test("AC-SIGNIN-STATES Tab stays in every card, whatever loads behind it later", async () => {
  const cards = [{}, { on: false }, { hash: "#signin=" + TOKEN }, { hash: "#invite=" + TOKEN }];
  for (const at of ["next/index.html", "weeks/w06/w06d1.html"]) for (const how of cards) {
    const wait = held(), p = await open({ at, ...how, routes: { "/auth/email/link": wait.promise, "/auth/email/claim": wait.promise } });
    const behind = p.doc.createElement("button"); p.doc.body.appendChild(behind);
    const stops = () => p.card().querySelectorAll("input, button, a[href]").filter((n) => !n.disabled);
    const tab = (shiftKey) => { let kept = false; p.key("Tab", { shiftKey, preventDefault() { kept = true; } }); return kept; };
    stops().at(-1).focus(); assert.equal(tab(false), true); assert.ok(p.doc.activeElement === stops()[0], at + JSON.stringify(how));
    assert.equal(tab(true), true); assert.ok(p.doc.activeElement === stops().at(-1));
    if (stops().length > 2) { stops()[1].focus(); assert.equal(tab(false), false, "between the ends the browser moves focus"); }
    if (how.hash) {
      p.at(".lc-go").focus(); p.at(".lc-go").click(); await p.settle();
      assert.ok(p.doc.activeElement === p.doc.body, "the button is off while it sends");
      assert.equal(tab(false), true);
      assert.ok(p.doc.activeElement === (stops()[0] || p.doc.body), "and Tab still doesn't reach the page behind");
      wait.answer(refuse(500, "x")); await p.settle();
      assert.equal(words(p.at(".lc-err")), "Sign-in is temporarily unavailable. Check your connection and try again.");
      assert.ok(p.doc.activeElement === p.at(".lc-go"), "focus is back on the button");
    }
    const over = p.doc.createElement("dialog"), inside = p.doc.createElement("button"); over.append(inside); p.doc.body.appendChild(over);
    inside.focus(); assert.equal(tab(false), false, "a window opened over the card keeps its own focus");
  }
});

test("AC-SIGNIN-LOOK the emailed-link and invite cards wear each page's own look, and every card can be seen", async () => {
  for (const kind of ["signin", "invite"]) {
    let p = await open({ hash: `#${kind}=${TOKEN}` });
    assert.match(p.at(".lc-privacy a").getAttribute("href"), /next\/privacy\.html$/);
    p = await open({ at: "weeks/w06/w06d1.html", hash: `#${kind}=${TOKEN}` });
    assert.ok(p.at(".lc-privacy") === null);
  }
  const p = await open(), sheets = ["next/shell.css", "next/learner.css"].map((f) => parseStylesheet(readRepo(f).replace(/^.*:(?:has|is)\(.*$/gm, "")));
  const styles = (env) => new StyleModel(sheets, env);
  await p.type("#es-email", EMAIL);
  for (const width of [390, 1440]) for (const node of [p.card(), ...p.card().querySelectorAll("*")]) {
    const css = styles({ width });
    assert.notEqual(css.computed(node, "display"), "none");
    assert.notEqual(css.computed(node, "visibility"), "hidden");
  }
  assert.equal(styles().computed(p.at("p"), "overflow-wrap"), "anywhere", "a long address wraps");
});

test("AC-SIGNIN-STATES each refusal says what happened and keeps what was typed", async () => {
  let p = await open({ on: false, routes: { "/auth/login": refuse(401, "bad_code") } });
  await p.type("#fde-access-code", "EXAMPLE-CODE");
  assert.equal(words(p.at(".lc-err")), "That code wasn’t recognized. Check it, or ask your trainer.");
  assert.equal(p.at("#fde-access-code").value, "EXAMPLE-CODE");
  p = await open({ on: false, routes: { "/auth/login": refuse(500, "x") } });
  await p.type("#fde-access-code", "EXAMPLE-CODE");
  assert.match(words(p.at(".lc-err")), /^Sign-in is temporarily unavailable\. Your code was not changed\./);
  p = await open({ routes: { "/auth/email/start": refuse(429, "try_later") } });
  await p.type("#es-email", EMAIL);
  assert.match(words(p.at(".lc-err")), /^Too many tries just now\./);
  assert.equal(p.at("#es-email").value, EMAIL);
  p = await open({ routes: { "/auth/email/verify": refuse(401, "bad_code") } });
  await p.type("#es-email", EMAIL); await p.type("#es-code", CODE);
  assert.equal(words(p.at(".lc-err")), "That code didn't work. Use the newest email, or send another.");
});

test("AC-SIGNIN-STATES a login the service turns away reads as it did, and every role signs in the same way", async () => {
  let p = await open({ on: false, routes: { "/auth/login": refuse(403, "cohort_ended") } });
  await p.type("#fde-access-code", "EXAMPLE-CODE");
  assert.match(words(p.at(".lc-err")), /^That code wasn’t recognized\./);
  p = await open({ routes: { "/auth/email/verify": refuse(403, "cohort_ended") } });
  await p.type("#es-email", EMAIL); await p.type("#es-code", CODE);
  assert.match(words(p.at(".lc-err")), /^Sign-in is temporarily unavailable\./);
  for (const role of ["trainer", "owner", "admin", "qc"]) {
    p = await open({ on: false, routes: { "/auth/login": { ...SESSION, role } } });
    await p.type("#fde-access-code", "EXAMPLE-CODE");
    assert.equal(JSON.parse(p.window.localStorage.getItem("fde_identity")).role, role);
  }
});

test("AC-SIGNIN-STATES the code step names the address as plain text, keeps it nowhere else, and drops it with the card", async (t) => {
  const said = []; for (const how of ["log", "info", "warn", "error", "debug"]) t.mock.method(console, how, (...a) => said.push(a.join(" ")));
  const p = await open(), kept = [], odd = "<b>avery</b>@example.com";
  for (const place of ["localStorage", "sessionStorage"]) p.window[place].setItem = (k, v) => kept.push(k + v);
  await p.type("#es-email", EMAIL);
  assert.equal(words(p.at("p")), "If avery@example.com is on your trainer’s list, a link and a code are on the way. Both work once, for 10 minutes.");
  assert.equal(p.doc.body.textContent.split(EMAIL).length, 2, "once");
  await p.press(".lc-alt");
  assert.equal(words(p.at("h2")), "Sign in");
  assert.equal(p.doc.body.textContent.includes(EMAIL), false);
  await p.type("#es-email", odd);
  assert.ok(words(p.at("p")).startsWith("If " + odd + " is on"));
  assert.ok(p.at("p b") === null, "never read as HTML");
  assert.equal([...kept, ...said, p.window.location.href, p.window.location.hash].join(" ").includes("example.com"), false);
});

test("AC-SIGNIN-STATES the code step fills on a phone, and takes a code pasted with its gap", async () => {
  const p = await open();
  await p.type("#es-email", EMAIL);
  assert.equal(words(p.at("h2")), "Check your email");
  const field = p.at("#es-code");
  assert.deepEqual(["autocomplete", "inputmode", "maxlength"].map((k) => field.getAttribute(k)), ["one-time-code", "numeric", "6"]);
  let stopped = 0;
  const paste = (text) => field.dispatch("paste", { clipboardData: { getData: () => text }, preventDefault() { stopped++; } });
  paste("482 913"); assert.equal(field.value, CODE);
  field.value = ""; paste("48"); assert.equal(field.value, ""); assert.equal(stopped, 1, "anything else pastes as it always does");
});

test("AC-SIGNIN-STATES a dead link offers a new email, and a dead invite offers the email way in", async () => {
  let p = await open({ hash: "#signin=" + TOKEN, routes: { "/auth/email/link": refuse(401, "bad_link") } });
  assert.equal(words(p.at("h2")), "Finish signing in");
  await p.press(".lc-go");
  assert.match(words(p.card()), /already used or has expired\. Each link works once, for 10 minutes\./);
  assert.ok(p.at("#es-email"));
  p = await open({ hash: "#invite=" + TOKEN, routes: { "/auth/email/claim": refuse(400, "bad_invite") } });
  await p.press(".lc-go");
  assert.equal(words(p.at(".lc-alt")), "Sign in with my email");
});

test("AC-SIGNIN-KEEP each way in sends what it always sent, and leaves what it always left", async () => {
  let p = await open();
  assert.deepEqual(p.calls(), [["/auth/email/status", null]], "opening the card asks once whether email is on");
  await p.type("#es-email", EMAIL); await p.type("#es-code", CODE);
  assert.deepEqual(p.calls().slice(1), [["/auth/email/start", { email: EMAIL }], ["/auth/email/verify", { email: EMAIL, code: CODE }]]);
  p = await open({ routes: { "/auth/email/verify": SESSION } });
  await p.type("#es-email", EMAIL); await p.type("#es-code", CODE);
  assert.deepEqual(JSON.parse(p.window.localStorage.getItem("fde_identity")), { code: SESSION.token, name: SESSION.name, role: "learner", via: "email" });
  assert.equal(p.window.localStorage.getItem("fde_session"), SESSION.token);
  p = await open({ on: false, routes: { "/auth/login": SESSION } });
  await p.type("#fde-access-code", "EXAMPLE-CODE");
  assert.deepEqual(p.calls().slice(1), [["/auth/login", { code: "EXAMPLE-CODE" }]]);
  assert.deepEqual(JSON.parse(p.window.localStorage.getItem("fde_identity")), { code: "EXAMPLE-CODE", name: SESSION.name, role: "learner" });
});

test("AC-SIGNIN-KEEP a link does nothing until the press, and its token is out of the address bar, off the page and out of the console", async (t) => {
  const said = []; for (const how of ["log", "info", "warn", "error", "debug"]) t.mock.method(console, how, (...a) => said.push(a.join(" ")));
  for (const [kind, route] of [["signin", "/auth/email/link"], ["invite", "/auth/email/claim"]]) {
    const p = await open({ hash: `#${kind}=${TOKEN}` });
    assert.equal(p.window.location.hash, "");
    assert.deepEqual(p.calls(), []);
    for (const node of [p.card(), ...p.card().querySelectorAll("*")]) {
      assert.equal([node.textContent, node.value, ...["href", "id", "class", "value"].map((k) => node.getAttribute(k))].join(" ").includes(TOKEN), false);
    }
    await p.press(".lc-go");
    assert.deepEqual(p.calls(), [[route, { token: TOKEN }]]);
  }
  assert.equal(said.join(" ").includes(TOKEN), false);
});

test("AC-SIGNIN-KEEP the older pages keep their card: access code first, the same words", async () => {
  const p = await open({ at: "weeks/w06/w06d1.html" });
  assert.equal(words(p.at("h2")), "Sign in to continue");
  assert.equal(words(p.at(".lc-label")), "Access code");
  assert.ok(p.at("#fde-access-code"));
  assert.equal(words(p.at(".lc-alt")), "Sign in with email instead");
  assert.deepEqual(p.calls(), [["/auth/email/status", null]]);
  await p.press(".lc-alt");
  assert.equal(words(p.at("h2")), "Sign in with your email");
  assert.equal(words(p.at(".lc-alt")), "Use my access code instead");
  assert.ok(p.at(".lc-privacy") === null);
  await p.type("#es-email", EMAIL);
  assert.match(words(p.at("p")), /^If that address is on your trainer's list, a sign-in email is on its way\./);
  assert.equal(p.doc.body.textContent.includes(EMAIL), false);
  let stopped = 0;
  p.at("#es-code").dispatch("paste", { clipboardData: { getData: () => "482 913" }, preventDefault() { stopped++; } });
  assert.equal(stopped, 0, "paste is the browser's own there");
});
