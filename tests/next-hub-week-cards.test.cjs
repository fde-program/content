"use strict";
// Draft 3 of the curriculum page (Charles, Dec 9): one full-width top bar. The left half resumes the next day with how
// far into it you are; the right half is this week's client lead with the ticket and pull request dates. The
// "This week with the client" column and the "Also:" line under each day are gone.
// (Replaces the Dec 7 client-card alignment checks, whose column this draft removes.)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", "next", f), "utf8");

// A small stand-in for the three nodes of the lead half, enough for leadHalf() to run.
function leadBox(signedIn) {
  const text = (t) => ({ textContent: t });
  const state = text("This week's client"), rest = text(" Read the ask and plan your tickets");
  const line = { firstChild: state, lastChild: rest, querySelector: () => state, appendChild: (n) => n };
  const nodes = { "lead-line": line, "lead-sub": text(""), "hub-lead-go": { href: "", textContent: "" } };
  const js = read("hub.js");
  const src = read("cohort-days.js") + js.slice(js.indexOf("  var LEAD = {"), js.indexOf("  /* ---------- render ---------- */"));
  const listeners = {};
  const box = {
    document: { getElementById: (id) => nodes[id], createTextNode: text, addEventListener: (n, f) => { listeners[n] = f; } },
    leadOn: () => signedIn, Date, Math, Number, String,
  };
  vm.runInNewContext(src + "; this.leadHalf = leadHalf; this.weekDates = weekDates;", box);
  return { box, nodes, state, rest, fire: (d) => listeners["fde-lead-info"]({ detail: d }) };
}

test("AC-HUBBAR-1: one top bar holds the resume day and the client lead, under a hidden page heading", () => {
  const html = read("index.html");
  assert.match(html, /<h1 class="sr-only" id="hub-h">Curriculum<\/h1>/);
  const bar = html.slice(html.indexOf('<section class="today today-bar"'), html.indexOf("</section>", html.indexOf('<section class="today today-bar"')));
  assert.match(bar, /id="hub-continue"/, "the resume button is in the bar");
  assert.match(bar, /id="hub-lead-half"/, "the client lead half is in the bar");
  assert.match(bar, /id="hub-lead-go" href="client-lead\.html#requirements">Read the client ask</);
  const css = read("hub.css");
  assert.match(css, /\.today\.today-bar \{[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\);/, "two halves side by side on wide screens");
});

test("AC-HUBBAR-2: the client column and the day rows' 'Also:' line are gone", () => {
  const js = read("hub.js"), css = read("hub.css");
  assert.doesNotMatch(js.replace(/\/\*[\s\S]*?\*\//g, ""), /This week with the client/, "only the header comment still names it");
  assert.doesNotMatch(js, /clientCol|day-rit/);
  assert.doesNotMatch(css, /^\.cl(-[a-z]+)? [{,]|^\.day-rit/m);
});

test("AC-HUBBAR-3: the lead half gives this week's ticket and pull request dates, and says when they have passed", () => {
  const b = leadBox(false);
  b.box.leadHalf(new Date(2026, 11, 7, 10, 0).getTime());            // Mon Dec 7 2026
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Tuesday 12/8. Pull request due Friday 12/11 at noon.");
  b.box.leadHalf(new Date(2026, 11, 9, 10, 0).getTime());            // Wed Dec 9
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets were due Tuesday 12/8. Pull request due Friday 12/11 at noon.");
  b.box.leadHalf(new Date(2026, 11, 11, 11, 59).getTime());          // Fri Dec 11, 11:59 AM: still due (Charles, Dec 10)
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets were due Tuesday 12/8. Pull request due Friday 12/11 at noon.");
  b.box.leadHalf(new Date(2026, 11, 11, 12, 1).getTime());           // Fri Dec 11, 12:01 PM: past
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets were due Tuesday 12/8. Pull request was due Friday 12/11 at noon.");
  b.box.leadHalf(new Date(2026, 11, 13, 10, 0).getTime());           // Sun Dec 13, the same week
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets were due Tuesday 12/8. Pull request was due Friday 12/11 at noon.");
  assert.equal(b.nodes["hub-lead-go"].href, "client-lead.html#requirements", "signed out, it opens the week's ask");
});

test("AC-HUBBAR-4: signed in with the lead page on, it names the lead, says there are new messages (no count) and returns to the chat", () => {
  const b = leadBox(true);
  b.fire({ name: "Dana Okafor", chat: 1, email: 1 });
  assert.equal(b.state.textContent, "Your client lead");
  assert.equal(b.rest.textContent, " Dana sent you new messages", "no message count on the page (Dec 9 review)");
  assert.doesNotMatch(b.rest.textContent, /\d/);
  assert.equal(b.nodes["hub-lead-go"].href, "client-lead.html#chat");
  assert.equal(b.nodes["hub-lead-go"].textContent, "Return to Dana");
  b.fire({ name: "<img src=x>", chat: 0 });
  assert.equal(b.rest.textContent, " <img is on chat for this week's ask", "names are set as text, never as HTML");
  assert.match(read("topnav.js"), /new CustomEvent\("fde-lead-info"/, "the top bar passes the lead's name and counts on");
});

// Cohort 2480's holiday weeks (Charles, Dec 16: tickets by Monday, Dec 21 and Dec 28; Dec 17: the pull request is due
// Thursday at noon, "keep it noon for the holiday weeks as well").
test("AC-HUBBAR-2480: in the Dec 21 week, cohort 2480 sees Monday tickets and a Thursday noon pull request", () => {
  const b = leadBox(false);
  b.box.COHORT = "2480";
  b.box.leadHalf(new Date(2026, 11, 21, 10, 0).getTime());           // Mon Dec 21
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Monday 12/21. Pull request due Thursday 12/24 at noon.");
  b.box.leadHalf(new Date(2026, 11, 22, 9, 0).getTime());            // Tue Dec 22
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets were due Monday 12/21. Pull request due Thursday 12/24 at noon.");
  b.box.leadHalf(new Date(2026, 11, 24, 11, 59).getTime());          // Thu Dec 24, 11:59 AM: still due
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets were due Monday 12/21. Pull request due Thursday 12/24 at noon.");
  b.box.leadHalf(new Date(2026, 11, 24, 12, 1).getTime());           // Thu Dec 24, 12:01 PM: past
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets were due Monday 12/21. Pull request was due Thursday 12/24 at noon.");
  b.box.leadHalf(new Date(2026, 11, 28, 10, 0).getTime());           // Mon Dec 28
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Monday 12/28. Pull request due Monday 1/4 by the end of the day.");
  b.box.leadHalf(new Date(2027, 0, 11, 10, 0).getTime());            // Mon Jan 11: back to the usual week
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Tuesday 1/12. Pull request due Friday 1/15 at noon.");
  b.box.leadHalf(new Date(2026, 11, 14, 10, 0).getTime());           // Mon Dec 14: an ordinary week for 2480 too
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Tuesday 12/15. Pull request due Friday 12/18 at noon.");
});

test("AC-HUBBAR-2480-only: other cohorts, near-miss names and signed-out visitors keep Tuesday and Friday", () => {
  for (const c of ["", "2463", "12480", "Cohort 24801", "UAT"]) {
    const b = leadBox(false);
    b.box.COHORT = c;
    b.box.leadHalf(new Date(2026, 11, 21, 10, 0).getTime());
    assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Tuesday 12/22. Pull request due Friday 12/25 at noon.", "cohort " + JSON.stringify(c));
  }
  const b = leadBox(false);
  b.box.COHORT = "Batch 2480";                                        // a label that holds the number still counts
  b.box.leadHalf(new Date(2026, 11, 21, 10, 0).getTime());
  assert.match(b.nodes["lead-sub"].textContent, /^Tickets due Monday 12\/21\./);
});

test("AC-HUBBAR-2480-load: the cohort comes from GET /me/class-link only, after sign-in, and nothing is written", () => {
  const js = read("hub.js");
  const fn = js.slice(js.indexOf("  function loadCohort()"), js.indexOf("  /* ---------- render ---------- */"));
  assert.match(fn, /"\/me\/class-link"/);
  assert.match(fn, /fde_identity/);
  assert.doesNotMatch(fn, /setItem|method:\s*"(POST|PUT|DELETE)"/, "reads only");
  assert.match(js, /render\(\);\n    loadCohort\(\);/, "boot asks once, after the first render");
});

// A box that runs loadCohort() against a stand-in window: storage, a run URL and a fetch that answers as given.
function cohortBox({ store, answer, throws }) {
  const nodes = { "lead-line": null, "lead-sub": { textContent: "" }, "hub-lead-go": null };
  const text = (t) => ({ textContent: t });
  const state = text("This week's client"), rest = text("");
  nodes["lead-line"] = { firstChild: state, lastChild: rest, querySelector: () => state, appendChild: (n) => n };
  nodes["hub-lead-go"] = { href: "", textContent: "" };
  const calls = [];
  const win = {
    FDE_RUN_URL: "https://worker.test/",
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem() { throw new Error("no writes"); }, removeItem() { throw new Error("no writes"); } },
    fetch: async (url, opts) => { calls.push({ url, opts }); if (throws) throw new Error("offline"); return answer; },
  };
  const js = read("hub.js");
  const src = read("cohort-days.js") + js.slice(js.indexOf("  var LEAD = {"), js.indexOf("  /* ---------- render ---------- */"));
  const box = { window: win, Promise, document: { getElementById: (id) => nodes[id], createTextNode: text, addEventListener() {} }, leadOn: () => false, Date, Math, Number, String };
  vm.runInNewContext(src + "; this.loadCohort = loadCohort; this.leadHalf = leadHalf; this.cohort = function () { return COHORT; };", box);
  return { box, nodes, calls };
}
const SIGNED = { fde_identity: '{"name":"Sam","role":"learner"}', fde_session: "tok" };
const ok = (body) => ({ ok: true, json: async () => body });
const settle = () => new Promise((r) => setTimeout(r, 0));

test("AC-HUBBAR-2480-nolink: with no Zoom link saved (link:null), the top-level cohort still gives 2480 its holiday dates", async () => {
  const b = cohortBox({ store: SIGNED, answer: ok({ ok: true, link: null, cohort: "2480" }) });
  b.box.loadCohort();
  await settle(); await settle(); await settle();
  assert.equal(b.calls.length, 1);
  assert.equal(b.calls[0].url, "https://worker.test/me/class-link");
  assert.equal(b.box.cohort(), "2480");
  b.box.leadHalf(new Date(2026, 11, 21, 10, 0).getTime());
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Monday 12/21. Pull request due Thursday 12/24 at noon.");
  // The older answer (cohort only inside link) still works, and the top-level field wins when both are there.
  const old = cohortBox({ store: SIGNED, answer: ok({ ok: true, link: { url: "https://example.zoom.us/j/0", cohort: "2480" } }) });
  old.box.loadCohort(); await settle(); await settle(); await settle();
  assert.equal(old.box.cohort(), "2480");
  const both = cohortBox({ store: SIGNED, answer: ok({ ok: true, link: { url: "https://example.zoom.us/j/0", cohort: "Cohort 2480" }, cohort: "2480" }) });
  both.box.loadCohort(); await settle(); await settle(); await settle();
  assert.equal(both.box.cohort(), "2480");
});

test("AC-HUBBAR-MORETIME: 2480 reads its Week 4 and Week 5 dates, and another cohort reads the usual ones", async () => {
  const at = async (cohort, ...when) => {
    const b = cohortBox({ store: SIGNED, answer: ok({ ok: true, link: null, cohort }) });
    b.box.loadCohort(); await settle(); await settle(); await settle();
    b.box.leadHalf(new Date(...when).getTime());
    return b.nodes["lead-sub"].textContent;
  };
  assert.equal(await at("2480", 2026, 11, 31, 13), "Tickets were due Monday 12/28. Pull request due Monday 1/4 by the end of the day.");
  assert.equal(await at("2480", 2027, 0, 4, 20), "Week 4 pull request due Monday 1/4 by the end of the day. Tickets due Wednesday 1/6. Pull request due Friday 1/8 at noon.");
  assert.equal(await at("2480", 2027, 0, 5, 9), "Tickets due Wednesday 1/6. Pull request due Friday 1/8 at noon.");
  for (const c of ["2463", "2567"]) {
    assert.equal(await at(c, 2026, 11, 31, 13), "Tickets were due Tuesday 12/29. Pull request due Friday 1/1 at noon.");
    assert.equal(await at(c, 2027, 0, 4, 20), "Tickets due Tuesday 1/5. Pull request due Friday 1/8 at noon.");
  }
});

test("AC-HUBBAR-2480-nolink-others: other cohorts, signed-out visitors and errors keep Tuesday and Friday, and no Zoom slot is filled", async () => {
  for (const [store, answer, throws] of [
    [SIGNED, ok({ ok: true, link: null, cohort: "2463" }), false],
    [SIGNED, ok({ ok: true, link: null, cohort: null }), false],
    [SIGNED, { ok: false, json: async () => ({ ok: false }) }, false],
    [SIGNED, null, true],
    [{}, ok({ ok: true, link: null, cohort: "2480" }), false],
  ]) {
    const b = cohortBox({ store, answer, throws });
    b.box.loadCohort(); await settle(); await settle(); await settle();
    if (!store.fde_session) assert.equal(b.calls.length, 0, "signed out: nothing fetched");
    b.box.leadHalf(new Date(2026, 11, 21, 10, 0).getTime());
    assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Tuesday 12/22. Pull request due Friday 12/25 at noon.");
  }
  const js = read("hub.js");
  const fn = js.slice(js.indexOf("  function loadCohort()"), js.indexOf("  /* ---------- render ---------- */"));
  assert.doesNotMatch(fn.replace(/\/\/.*$/gm, ""), /wk-zoom|zoom|innerHTML|createElement|link\.url/i, "the cohort read never draws a Zoom button");
  assert.match(js, /<span class="wk-zoom" hidden><\/span>/, "the Zoom slot starts hidden");
  assert.match(read("hub.css"), /\.wk-zoom\[hidden\] \{ display: none; \}/);
  const cl = read("class-link.js");
  assert.match(cl, /if \(!l \|\| !zoomOk\(l\.url\)\) return null;/, "class-link.js draws only a checked link, never for link:null");
});
