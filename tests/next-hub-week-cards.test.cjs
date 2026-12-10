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
