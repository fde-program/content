const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const fixtures = require("../assets/js/persona-communications-fixtures.js");
const comms = require("../assets/js/persona-communications.js");
const { loadPage, hexRgb, contrast } = require("./support/page-model.cjs");

class MemoryStorage {
  constructor(initial = {}) { this.values = new Map(Object.entries(initial)); this.calls = []; }
  getItem(key) { this.calls.push(["get", key]); return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.calls.push(["set", key]); this.values.set(key, String(value)); }
  removeItem(key) { this.calls.push(["remove", key]); this.values.delete(key); }
}

class SpyStorage extends MemoryStorage {
  writes() { return this.calls.filter(([method]) => method !== "get"); }
}

const VOID_TAGS = new Set(["meta", "link", "input", "br", "img", "hr"]);

class DomElement {
  constructor(doc, tag) {
    this.ownerDocument = doc;
    this.tagName = tag.toUpperCase();
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.listeners = new Map();
    this.ownText = "";
    this.hidden = false;
    this.value = "";
    this.tabIndex = 0;
    this.type = "";
    this.scrollTop = 0;
    this.scrollHeight = 0;
  }
  get id() { return this.getAttribute("id") || ""; }
  get className() { return this.getAttribute("class") || ""; }
  set className(value) { this.setAttribute("class", value); }
  get textContent() { return this.ownText + this.children.map((child) => child.textContent).join(""); }
  set textContent(value) { this.children.forEach((child) => { child.parentNode = null; }); this.children = []; this.ownText = String(value); }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name === "hidden") this.hidden = true;
    if (name === "tabindex") this.tabIndex = Number(value);
  }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  hasAttribute(name) { return this.attributes.has(name); }
  appendChild(node) { node.parentNode = this; this.children.push(node); return node; }
  replaceChildren(...nodes) { this.textContent = ""; nodes.forEach((node) => this.appendChild(node)); }
  isConnected() {
    let node = this;
    while (node.parentNode) node = node.parentNode;
    return node === this.ownerDocument.documentElement;
  }
  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }
  dispatch(type, init = {}) {
    const event = Object.assign({ type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }, init);
    (this.listeners.get(type) || []).forEach((listener) => listener.call(this, event));
    return event;
  }
  click() { return this.dispatch("click"); }
  focus() { this.ownerDocument.activeElement = this; }
  descendants() { return this.children.flatMap((child) => [child, ...child.descendants()]); }
}

class DomDocument {
  constructor(html, view) {
    this.defaultView = view;
    this.readyState = "complete";
    this.documentElement = new DomElement(this, "#root");
    this.activeElement = null;
    this.parse(html);
  }
  parse(html) {
    const stack = [this.documentElement];
    const pattern = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g;
    let match;
    while ((match = pattern.exec(html))) {
      if (match[5] !== undefined) {
        stack[stack.length - 1].appendChild(Object.assign(new DomElement(this, "#text"), { ownText: match[5] }));
        continue;
      }
      if (!match[2]) continue;
      const tag = match[2].toLowerCase();
      if (match[1]) {
        while (stack.length > 1 && stack.pop().tagName !== tag.toUpperCase());
        continue;
      }
      const element = new DomElement(this, tag);
      for (const attr of match[3].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) element.setAttribute(attr[1], attr[2] === undefined ? "" : attr[2]);
      stack[stack.length - 1].appendChild(element);
      if (!VOID_TAGS.has(tag) && !match[4]) stack.push(element);
    }
  }
  all() { return this.documentElement.descendants().filter((node) => node.tagName !== "#TEXT"); }
  createElement(tag) { return new DomElement(this, tag); }
  getElementById(id) { return this.all().find((node) => node.id === id) || null; }
  querySelectorAll(selector) {
    const match = /^\[([\w-]+)\]$/.exec(selector);
    if (!match) throw new Error(`Unsupported selector ${selector}`);
    return this.all().filter((node) => node.hasAttribute(match[1]));
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

// The old root page only forwards now; the simulation runs on the new-design page.
const PAGE_HTML = fs.readFileSync(path.resolve(__dirname, "..", "next", "persona-communications.html"), "utf8");
const LEARNER = { code: "SYN-LEARNER-01", name: "Synthetic Learner", role: "learner" };

function brightened(color, factor) {
  return color.map((channel) => Math.min(255, channel * factor));
}

function filterFactor(filter) {
  const match = /^brightness\(\s*([\d.]+)(%?)\s*\)$/.exec(filter);
  assert.ok(match, `expected a brightness() hover filter, got ${filter}`);
  return Number(match[1]) / (match[2] ? 100 : 1);
}

// Retired: this checked the old root persona and client pages' buttons (.pc-send, .cc-launch). Both pages only forward now.

function mountPage({ storage = new SpyStorage({ fde_identity: JSON.stringify(LEARNER) }), query = "?simClock=accelerated", clock, html = PAGE_HTML } = {}) {
  const network = [];
  const intervals = [];
  const view = {
    localStorage: storage,
    location: { search: query },
    setInterval(fn, ms) { intervals.push(ms); return intervals.length; },
    fetch(...args) { network.push(["fetch", args]); throw new Error("network blocked"); },
    XMLHttpRequest: function () { network.push(["xhr"]); throw new Error("network blocked"); },
    WebSocket: function () { network.push(["websocket"]); throw new Error("network blocked"); }
  };
  view.navigator = { sendBeacon(...args) { network.push(["beacon", args]); return false; } };
  const doc = new DomDocument(html, view);
  const saved = {};
  for (const name of ["fetch", "XMLHttpRequest", "WebSocket"]) { saved[name] = globalThis[name]; globalThis[name] = view[name]; }
  let app;
  try { app = comms.init(doc, clock ? { clock } : {}); }
  finally { for (const name of Object.keys(saved)) globalThis[name] = saved[name]; }
  const $ = (id) => doc.getElementById(id);
  return { doc, storage, network, intervals, app, $ };
}

function withNetworkBlocked(page, fn) {
  const saved = {};
  for (const name of ["fetch", "XMLHttpRequest", "WebSocket"]) { saved[name] = globalThis[name]; globalThis[name] = page.doc.defaultView[name]; }
  try { return fn(); }
  finally { for (const name of Object.keys(saved)) globalThis[name] = saved[name]; }
}

function sendChat(page, text) {
  page.$("pc-chat-input").value = text;
  return page.$("pc-chat-form").dispatch("submit");
}

function sendEmail(page, subject, body) {
  page.$("pc-compose-subject").value = subject;
  page.$("pc-compose-body").value = body;
  return page.$("pc-compose-form").dispatch("submit");
}

function threadRows(page) { return page.$("pc-inbox-list").children; }
function threadBadge(page) { return page.$("pc-thread-view").descendants().find((node) => /\bpc-status\b/.test(node.className)); }
function advanceButton(page, minutes) { return page.doc.querySelectorAll("[data-clock-advance]").find((node) => node.getAttribute("data-clock-advance") === String(minutes)); }

function projectThread(state, projectId, fields, now, id) {
  const thread = comms.createEmailThread(projectId, fields, now, id);
  state.projects[projectId].threads.push(thread);
  return thread;
}

for (const projectId of ["juniper-vale", "morrowfield"]) {
  test(`${projectId} chat and email use one fixture-owned truth`, () => {
    const scenario = fixtures.scenarios[projectId];
    const prompt = projectId === "juniper-vale"
      ? "Can we promise the intake path will never fail again?"
      : "Can we call the payment path done if the API returns 200?";
    const chat = comms.generateChatReply(projectId, prompt);
    const now = fixtures.fixtureEpoch;
    const thread = comms.createEmailThread(projectId, { subject: "Scope and evidence", body: prompt }, now, `${projectId}-shared`);
    const email = comms.generateEmailReply(projectId, thread);

    assert.ok(scenario.facts[chat.factId]);
    assert.ok(scenario.facts[email.factId]);
    assert.ok(Object.values(scenario.facts).every((fact) => /^client-delivery\.html · /.test(fact.source)));
    assert.match(chat.text, new RegExp(scenario.facts[chat.factId].businessOutcome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(email.text, new RegExp(scenario.facts[email.factId].businessOutcome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.equal(chat.role, scenario.technicalLeadLabel);
    assert.match(scenario.technicalLeadLabel, /lead$/, "technical lead remains a functional label");
    assert.ok(!/(Nadia|Ferreira|Priya|Natarajan)/.test(scenario.technicalLeadLabel), "technical lead is not a named person");
  });
}

test("chat replies are deterministic and cover clarification, negotiation, and justified pushback", () => {
  const clarification = comms.generateChatReply("juniper-vale", "What evidence should I show about the dispute chain?");
  const negotiation = comms.generateChatReply("juniper-vale", "Help me negotiate a smaller scope instead.");
  const pushback = comms.generateChatReply("juniper-vale", "Promise this will never fail and ship today.");

  assert.deepEqual(clarification, comms.generateChatReply("juniper-vale", "What evidence should I show about the dispute chain?"));
  assert.equal(clarification.intent, "clarify");
  assert.equal(negotiation.intent, "negotiate");
  assert.equal(pushback.intent, "pushback");
  assert.match(negotiation.text, /Option A/);
  assert.match(pushback.text, /push back|risk|smallest defensible/i);
});

test("built-in pushback and overclaim suggestions route to pushback without broad done/enough matching", () => {
  const insurancePrompt = fixtures.scenarios["juniper-vale"].chatPrompts[2];
  const paymentsPrompt = fixtures.scenarios.morrowfield.chatPrompts[1];
  assert.equal(comms.generateChatReply("juniper-vale", insurancePrompt).intent, "pushback");
  assert.equal(comms.generateChatReply("morrowfield", paymentsPrompt).intent, "pushback");
  assert.match(comms.generateChatReply("morrowfield", paymentsPrompt).text, /push back on that commitment/);

  assert.equal(comms.generateChatReply("morrowfield", "What does done look like for reconciliation?").intent, "clarify");
  assert.equal(comms.generateChatReply("juniper-vale", "Is the privacy evidence enough for the sponsor?").intent, "clarify");
});

test("email delay is deterministic, inclusive of 15–30 minutes, and reveals only at deliverAt", () => {
  const state = comms.initialState();
  const sentAt = fixtures.fixtureEpoch;
  const thread = projectThread(state, "morrowfield", {
    subject: "Payment evidence",
    body: "Can we agree a smaller milestone with a reconciliation check?"
  }, sentAt, "boundary-thread");
  const delay = (thread.deliverAt - thread.sentAt) / 60000;

  assert.ok(delay >= 15 && delay <= 30);
  assert.equal(comms.threadStatus(thread, sentAt), "sent");
  assert.equal(comms.threadStatus(thread, sentAt + 1), "awaiting");
  assert.equal(comms.revealDueReplies(state, thread.deliverAt - 1), true, "status transition is persisted");
  assert.equal(thread.messages.length, 1, "reply is not created before deliverAt");
  assert.equal(thread.status, "awaiting");
  assert.equal(comms.revealDueReplies(state, thread.deliverAt), true);
  assert.equal(thread.messages.length, 2);
  assert.equal(thread.messages[1].from, "stakeholder");
  assert.equal(thread.status, "replied");
  assert.equal(comms.revealDueReplies(state, thread.deliverAt + 1), false, "reply is generated once");
});

test("injected clock accelerates delayed replies without real waiting", () => {
  const state = comms.initialState();
  const clock = comms.createInjectedClock(fixtures.fixtureEpoch);
  const thread = projectThread(state, "juniper-vale", {
    subject: "Intake scope",
    body: "I propose a smaller milestone because the intake fallback needs evidence."
  }, clock.now(), "clock-thread");

  clock.set(thread.deliverAt - 1);
  comms.revealDueReplies(state, clock.now());
  assert.equal(thread.messages.length, 1);
  clock.advance(1);
  comms.revealDueReplies(state, clock.now());
  assert.equal(thread.messages.length, 2);
  assert.equal(clock.mode, "injected");
});

test("local persistence uses an opaque identity hash and reset removes only simulation state", () => {
  const identity = { code: "REAL-LOOKING-CODE", name: "Synthetic Learner", role: "learner" };
  const storage = new MemoryStorage({ fde_results: "keep", fde_progress_REAL: "keep" });
  const store = comms.createStore(storage, identity);
  const state = store.load();
  state.selectedProject = "morrowfield";
  assert.equal(store.save(state), true);

  assert.match(store.key, /^fde_local_synthetic_persona_v2:local-/);
  assert.ok(!store.key.includes(identity.code));
  assert.equal(store.load().selectedProject, "morrowfield");
  const reset = store.reset();
  assert.equal(reset.selectedProject, "juniper-vale");
  assert.equal(storage.getItem("fde_results"), "keep");
  assert.equal(storage.getItem("fde_progress_REAL"), "keep");
  assert.equal(storage.getItem(store.key), null);
});

test("existing browser identity seam is read without creating credentials", () => {
  const storage = new MemoryStorage({
    fde_identity: JSON.stringify({ code: "L-001", name: "Local Learner", role: "learner" }),
    fde_session: "existing-session"
  });
  assert.deepEqual(comms.readExistingIdentity(storage), { code: "L-001", name: "Local Learner", role: "learner" });
  assert.equal(comms.readExistingIdentity(new MemoryStorage()), null);
  assert.ok(storage.calls.every(([method]) => method === "get"), "identity seam is read-only");
});

test("includesWord matches whole words only", () => {
  assert.equal(comms.includesWord("expand the company panel", "pan"), false);
  assert.equal(comms.includesWord("open the dialog slowly", "log"), false);
  assert.equal(comms.includesWord("our philosophy", "phi"), false);
  assert.equal(comms.includesWord("never log the pan", "pan"), true);
  assert.equal(comms.includesWord("duplicate payments", "payment"), true);
  assert.equal(comms.includesWord("avoid a double-book", "double-book"), true);
  assert.equal(comms.selectFact("morrowfield", "Our company wants to expand the dashboard panel").id, "observability");
  assert.equal(comms.selectFact("juniper-vale", "Explain the delivery philosophy for this quarter").id === "logging", false);
});

test("learner-authored markup is rendered as text, never executable HTML", () => {
  const doc = new DomDocument("", {});
  const container = doc.createElement("div");
  const attack = '<img src=x onerror="globalThis.pwned=true"><script>pwned()</script>';
  const article = comms.renderTextMessage(doc, container, { from: "learner", text: attack }, { learner: "Learner", persona: "Lead" });

  assert.equal(article.children[1].textContent, attack);
  assert.equal(article.children[1].children.length, 0);
  assert.equal(container.children.length, 1);
});

test("tab keyboard behavior supports arrows, Home, End, and wrapping", () => {
  assert.equal(comms.nextTabIndex("ArrowRight", 2, 3), 0);
  assert.equal(comms.nextTabIndex("ArrowLeft", 0, 3), 2);
  assert.equal(comms.nextTabIndex("ArrowDown", 0, 3), 1);
  assert.equal(comms.nextTabIndex("Home", 2, 3), 0);
  assert.equal(comms.nextTabIndex("End", 0, 3), 2);
  assert.equal(comms.nextTabIndex("Enter", 1, 3), 1);
});

test("missing browser identity shows the existing sign-in gate without creating credentials", () => {
  const storage = new SpyStorage();
  const page = mountPage({ storage, query: "" });

  assert.equal(page.app.identity, null);
  assert.equal(page.$("pc-auth-gate").hidden, false);
  assert.equal(page.$("pc-experience").hidden, true);
  assert.equal(page.$("pc-identity-name").textContent, "not signed in");
  assert.deepEqual(storage.writes(), []);
  assert.deepEqual(page.network, []);
});

test("channel and project tabs follow the keyboard tab pattern through init()", () => {
  const page = mountPage();
  const tabs = page.doc.querySelectorAll("[data-channel-tab]");
  const panels = page.doc.querySelectorAll("[data-channel-panel]");
  const visible = () => panels.filter((panel) => !panel.hidden).map((panel) => panel.getAttribute("data-channel-panel"));

  assert.ok(tabs.every((tab) => tab.getAttribute("role") === "tab"));
  assert.deepEqual(visible(), ["chat"]);

  const arrow = tabs[0].dispatch("keydown", { key: "ArrowRight" });
  assert.equal(arrow.defaultPrevented, true);
  assert.equal(page.doc.activeElement, tabs[1]);
  assert.deepEqual(tabs.map((tab) => tab.getAttribute("aria-selected")), ["false", "true", "false"]);
  assert.deepEqual(tabs.map((tab) => tab.tabIndex), [-1, 0, -1]);
  assert.deepEqual(visible(), ["inbox"]);

  tabs[1].dispatch("keydown", { key: "End" });
  assert.equal(page.doc.activeElement, tabs[2]);
  assert.deepEqual(visible(), ["coaching"]);
  tabs[2].dispatch("keydown", { key: "ArrowRight" });
  assert.equal(page.doc.activeElement, tabs[0]);
  assert.deepEqual(visible(), ["chat"]);
  assert.equal(tabs[0].dispatch("keydown", { key: "Enter" }).defaultPrevented, false);

  const projects = page.doc.querySelectorAll("[data-project-tab]");
  projects[0].dispatch("keydown", { key: "ArrowLeft" });
  assert.equal(page.doc.activeElement, projects[1]);
  assert.deepEqual(projects.map((tab) => tab.getAttribute("aria-selected")), ["false", "true"]);
  assert.equal(page.$("pc-project-title").textContent, fixtures.scenarios.morrowfield.projectLabel);
  assert.equal(page.$("pc-lead-label").textContent, fixtures.scenarios.morrowfield.technicalLeadLabel);
  assert.equal(page.$("pc-compose-to").value, fixtures.scenarios.morrowfield.stakeholderLabel);
});

for (const projectId of ["juniper-vale", "morrowfield"]) {
  test(`${projectId} UI chat replies render as text and announce only the latest reply`, () => {
    const page = mountPage({ query: `?simClock=accelerated&project=${projectId}` });
    const scenario = fixtures.scenarios[projectId];
    const log = page.$("pc-chat-log");
    const announcer = page.$("pc-chat-announcer");
    const attack = '<img src=x onerror="globalThis.pwned=true"> Can we ship today?';

    assert.equal(log.hasAttribute("aria-live"), false, "transcript is not re-announced on rerender");
    assert.equal(announcer.getAttribute("aria-live"), "polite");

    withNetworkBlocked(page, () => sendChat(page, attack));
    const expected = comms.generateChatReply(projectId, attack);
    const messages = log.children;
    assert.equal(messages.length, 3);
    assert.equal(messages[1].children[1].textContent, attack);
    assert.ok(messages[1].descendants().every((node) => node.tagName !== "IMG"));
    assert.equal(messages[2].children[0].textContent, scenario.technicalLeadLabel);
    assert.equal(messages[2].children[1].textContent, expected.text);
    assert.equal(announcer.textContent, `${scenario.technicalLeadLabel}: ${expected.text}`);
    assert.equal(page.$("pc-chat-input").value, "");
    assert.equal(page.doc.activeElement, page.$("pc-chat-input"));
    assert.equal(globalThis.pwned, undefined);
    assert.deepEqual(page.network, []);
  });
}

test("UI compose moves a thread through sent, awaiting, and replied at deliverAt only", () => {
  const page = mountPage();
  page.doc.querySelectorAll("[data-channel-tab]")[1].click();
  withNetworkBlocked(page, () => sendEmail(page, "Rollout boundary", "Can we agree a smaller scope because the intake evidence is pending?"));

  const thread = page.app.state.projects["juniper-vale"].threads.at(-1);
  const delayMinutes = (thread.deliverAt - thread.sentAt) / 60000;
  assert.ok(delayMinutes >= 15 && delayMinutes <= 30);
  assert.equal(threadBadge(page).textContent, "Sent");
  assert.match(threadRows(page)[0].textContent, /^Rollout boundarySent · /);
  assert.match(page.$("pc-compose-status").textContent, /15–30 minute/);
  assert.equal(page.$("pc-inbox-announcer").textContent, "");

  page.app.clock.set(thread.deliverAt - 15 * 60000 - 1);
  advanceButton(page, 15).click();
  assert.equal(page.app.clock.now(), thread.deliverAt - 1);
  assert.equal(threadBadge(page).textContent, "Awaiting reply");
  assert.equal(thread.messages.length, 1);
  assert.match(page.$("pc-thread-view").textContent, /Synthetic reply due in about 1 min/);
  assert.equal(page.$("pc-inbox-announcer").textContent, "");

  page.app.clock.set(thread.deliverAt - 15 * 60000);
  advanceButton(page, 15).click();
  assert.equal(threadBadge(page).textContent, "Replied");
  assert.equal(thread.messages.length, 2);
  assert.equal(thread.messages[1].from, "stakeholder");
  assert.match(page.$("pc-thread-view").textContent, new RegExp(fixtures.scenarios["juniper-vale"].stakeholderLabel));
  assert.equal(page.$("pc-inbox-announcer").textContent, `${fixtures.scenarios["juniper-vale"].stakeholderLabel} replied to “Rollout boundary”.`);
  assert.equal(page.$("pc-thread-view").hasAttribute("aria-live"), false);
  assert.deepEqual(page.network, []);
  assert.deepEqual(page.intervals, [], "accelerated mode has no real-time polling");
});

test("selecting an inbox thread keeps keyboard focus on the selected row", () => {
  const page = mountPage();
  sendEmail(page, "Second thread", "What evidence do you need before the review?");
  const [newest, seed] = threadRows(page);
  assert.equal(newest.getAttribute("aria-pressed"), "true");

  seed.focus();
  seed.click();
  const rows = threadRows(page);
  const selected = rows.find((row) => row.getAttribute("aria-pressed") === "true");
  assert.equal(selected.getAttribute("data-thread-id"), "juniper-vale-seed");
  assert.equal(page.doc.activeElement, selected);
  assert.ok(page.doc.activeElement.isConnected());
});

test("coaching through the UI is formative and writes nothing to grading, progress, or simulation storage", () => {
  const storage = new SpyStorage({
    fde_identity: JSON.stringify(LEARNER),
    fde_results: JSON.stringify({ score: 10 }),
    fde_progress_LOCAL: JSON.stringify({ w01d1: "completed" }),
    fde_summary: "keep"
  });
  const before = new Map(storage.values);
  const page = mountPage({ storage });
  sendChat(page, "Thanks. What evidence shows the risk? I propose a narrower scope because claimant impact matters.");
  sendEmail(page, "Next review", "The owner will review the included scope next week.");

  const writesBeforeCoaching = storage.writes().length;
  page.$("pc-run-coaching").click();
  const items = page.$("pc-coaching-results").children;

  assert.equal(storage.writes().length, writesBeforeCoaching, "coaching does not persist anything");
  assert.deepEqual(items.map((item) => item.children[0].textContent), ["Clarity", "Question quality", "Persuasion", "Respectful pushback", "Expectation-setting", "Rapport"]);
  assert.match(page.$("pc-coaching-status").textContent, /Formative only/);
  assert.ok(storage.writes().every(([, key]) => key === page.app.store.key));
  assert.ok(page.app.store.key.startsWith("fde_local_synthetic_persona_v2:"));
  for (const [key, value] of before) assert.equal(storage.getItem(key), value);
  assert.deepEqual(page.network, []);
});

test("UI reset clears only the active simulation key and re-renders initial state", () => {
  const storage = new SpyStorage({ fde_identity: JSON.stringify(LEARNER), fde_results: "keep", fde_progress_LOCAL: "keep" });
  const page = mountPage({ storage });
  sendChat(page, "How should I explain the rollback owner?");
  sendEmail(page, "Reset me", "Please confirm the owner.");
  assert.ok(storage.getItem(page.app.store.key));

  page.$("pc-reset").click();
  assert.equal(page.$("pc-chat-log").children.length, 1);
  assert.equal(threadRows(page).length, 1);
  assert.match(page.$("pc-reset-status").textContent, /No curriculum progress or assessment data was touched/);
  assert.equal(storage.getItem("fde_results"), "keep");
  assert.equal(storage.getItem("fde_progress_LOCAL"), "keep");
  assert.equal(storage.getItem("fde_identity"), JSON.stringify(LEARNER));
  assert.ok(storage.calls.filter(([method]) => method === "remove").every(([, key]) => key === page.app.store.key));
});

test("accelerated clock state is isolated from system-clock state", () => {
  const storage = new SpyStorage({ fde_identity: JSON.stringify(LEARNER) });
  const accelerated = mountPage({ storage, query: "?simClock=accelerated" });
  sendEmail(accelerated, "Accelerated only", "Can we test the delayed reply?");
  assert.equal(accelerated.$("pc-clock-tools").hidden, false);

  const system = mountPage({ storage, query: "", clock: comms.createInjectedClock(fixtures.fixtureEpoch) });
  assert.equal(system.$("pc-clock-tools").hidden, true);
  assert.notEqual(system.app.store.key, accelerated.app.store.key);
  assert.ok(accelerated.app.store.key.startsWith(system.app.store.key));
  assert.ok(!system.app.state.projects["juniper-vale"].threads.some((thread) => thread.subject === "Accelerated only"));

  system.$("pc-reset").click();
  assert.ok(storage.getItem(accelerated.app.store.key), "system reset leaves accelerated state alone");
});

test("system clock mode polls locally for due replies without network access", () => {
  const page = mountPage({ query: "" });
  assert.equal(page.app.clock.mode, "system");
  assert.deepEqual(page.intervals, [30000]);
  assert.deepEqual(page.network, []);
});

test("retired-scenario v1 state stays stored untouched, is disclosed, and old deep links map to active engagements", () => {
  const seam = `${LEARNER.code}|${LEARNER.role}`;
  const legacyKey = `fde_local_synthetic_persona_v1:local-${comms.hashText(seam)}:accelerated`;
  const legacyValue = JSON.stringify({ version: 1, selectedProject: "retired", projects: {} });
  const storage = new SpyStorage({ fde_identity: JSON.stringify(LEARNER), [legacyKey]: legacyValue });
  const page = mountPage({ storage, query: "?simClock=accelerated&project=riverbend" });

  assert.equal(page.app.state.selectedProject, "juniper-vale", "legacy riverbend deep link opens the insurance engagement");
  assert.notEqual(page.app.store.key, legacyKey);
  const note = page.$("pc-legacy-note");
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /remains stored in this browser, untouched/);

  sendChat(page, "How should I frame the next claimant update?");
  page.$("pc-reset").click();
  assert.equal(storage.getItem(legacyKey), legacyValue, "v1 practice history is never deleted or rewritten");

  const fresh = mountPage({ query: "?simClock=accelerated&project=meridian" });
  assert.equal(fresh.app.state.selectedProject, "morrowfield", "legacy meridian deep link opens the payments engagement");
  assert.equal(fresh.$("pc-legacy-note").hidden, true, "no notice without stored legacy state");
});

const NEXT_HTML = fs.readFileSync(path.resolve(__dirname, "..", "next", "persona-communications.html"), "utf8");

test("the new-design page runs the same simulation and opens the project its link names", () => {
  for (const id of new Set([...fs.readFileSync(path.resolve(__dirname, "..", "assets", "js", "persona-communications.js"), "utf8")
    .matchAll(/getElementById\("([^"]+)"\)/g)].map((m) => m[1]))) {
    assert.ok(NEXT_HTML.includes(`id="${id}"`), "next/persona-communications.html has #" + id);
  }
  assert.match(NEXT_HTML, /<script src="\.\.\/assets\/js\/persona-communications-fixtures\.js"><\/script>\s*<script src="\.\.\/assets\/js\/persona-communications\.js"><\/script>/);
  assert.match(NEXT_HTML, /<script src="shell\.js"><\/script>\s*<script src="learner\.js"><\/script>/, "the top bar shows who is signed in");
  assert.match(NEXT_HTML, /<link rel="stylesheet" href="learner\.css">/);
  for (const [query, project] of [["?project=morrowfield", "morrowfield"], ["?project=juniper-vale", "juniper-vale"], ["?project=meridian", "morrowfield"], ["?project=<x>", "juniper-vale"]]) {
    const page = mountPage({ html: NEXT_HTML, query });
    assert.equal(page.app.state.selectedProject, project, query);
    const tab = page.doc.querySelectorAll("[data-project-tab]").find((b) => b.getAttribute("data-project-tab") === project);
    assert.equal(tab.getAttribute("aria-selected"), "true", query + " selects its tab");
    assert.equal(page.$("pc-experience").hidden, false);
    assert.deepEqual(page.network, [], "no network");
  }
  const page = mountPage({ html: NEXT_HTML, query: "?project=morrowfield" });
  withNetworkBlocked(page, () => sendChat(page, "What is in scope this week?"));
  assert.equal(page.$("pc-chat-log").children.length >= 2, true, "a reply arrives in the new page's log");
  const out = mountPage({ html: NEXT_HTML, storage: new SpyStorage(), query: "?project=morrowfield" });
  assert.equal(out.$("pc-auth-gate").hidden, false, "signed out: the sign-in note shows");
  assert.equal(out.$("pc-experience").hidden, true);
  assert.match(NEXT_HTML, /href="client-lead\.html">Go to your client lead to sign in/);
  const reg = JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", "next", "viz", "registry.json"), "utf8"));
  const entry = reg.components.find((c) => c.id === "persona-sim");
  assert.ok(entry && entry.decision === "one-off" && entry.used_in.includes("persona-communications"));
});
