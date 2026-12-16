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
  const src = js.slice(js.indexOf("  var LEAD = {"), js.indexOf("  /* ---------- render ---------- */"));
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

// Cohort 2480's holiday weeks (Charles, Dec 16: tickets by Monday, pull request Thursday 11:59 PM, Dec 21 and Dec 28).
test("AC-HUBBAR-2480: in its two holiday weeks, cohort 2480 sees Monday tickets and a Thursday 11:59 PM pull request", () => {
  const b = leadBox(false);
  b.box.COHORT = "2480";
  b.box.leadHalf(new Date(2026, 11, 21, 10, 0).getTime());           // Mon Dec 21
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Monday 12/21. Pull request due Thursday 12/24 at 11:59 PM.");
  b.box.leadHalf(new Date(2026, 11, 22, 9, 0).getTime());            // Tue Dec 22
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets were due Monday 12/21. Pull request due Thursday 12/24 at 11:59 PM.");
  b.box.leadHalf(new Date(2026, 11, 24, 23, 58).getTime());          // Thu Dec 24, 11:58 PM: still due
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets were due Monday 12/21. Pull request due Thursday 12/24 at 11:59 PM.");
  b.box.leadHalf(new Date(2026, 11, 25, 0, 1).getTime());            // Fri Dec 25, 12:01 AM: past
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets were due Monday 12/21. Pull request was due Thursday 12/24 at 11:59 PM.");
  b.box.leadHalf(new Date(2026, 11, 28, 10, 0).getTime());           // Mon Dec 28
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Monday 12/28. Pull request due Thursday 12/31 at 11:59 PM.");
  b.box.leadHalf(new Date(2027, 0, 4, 10, 0).getTime());             // Mon Jan 4: back to the usual week
  assert.equal(b.nodes["lead-sub"].textContent, "Tickets due Tuesday 1/5. Pull request due Friday 1/8 at noon.");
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
