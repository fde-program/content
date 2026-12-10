// AC-TLEN-1..3: a plain warning before the first Send when a ticket runs long (Charles, Dec 10: "12k plus the check";
// backend fde-backend PR 107, GET /leads/ticket-check). The learner can still send. Over 12,000 characters the site
// shows no error: the approver answers by email asking for a smaller scope.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");

test("AC-TLEN-1: the mail form has a status line for the warning, above the error line", () => {
  const src = read("client-lead.js");
  assert.match(src, /h\("p", \{ class: "sim-warn", id: "sim-warn", role: "status" \}\),\n      h\("p", \{ class: "sim-err", id: "sim-err", role: "alert" \}\),/);
});

test("AC-TLEN-2: the first Send checks the tickets for this recipient, shows the warning and becomes Send anyway; a failed check sends", () => {
  const src = read("client-lead.js");
  const i = src.indexOf("async function sendMail(form)");
  const body = src.slice(i, src.indexOf("async function tick(box)"));
  assert.match(body, /if \(!form\.hasAttribute\("data-len-ok"\)\) \{\n      form\.setAttribute\("data-len-ok", ""\);/, "checked once per form");
  assert.match(body, /var chk = await call\("\/leads\/ticket-check" \+ \(to \? "\?to=" \+ encodeURIComponent\(to\) : ""\)\);/);
  assert.match(body, /if \(chk\.ok && chk\.body && chk\.body\.warning\) \{/, "only a warning stops the first Send; any failure goes on to send");
  assert.match(body, /sb\.textContent = "Send anyway";/);
  assert.match(body, /wn\.textContent = chk\.body\.warning;/, "the service's words, as text");
  assert.ok(body.indexOf("/leads/ticket-check") < body.indexOf('call("/leads/email"'), "the check runs before the email");
  assert.doesNotMatch(body, /ticket_too_long/, "no site stop over 12,000: she answers by email");
});

test("AC-TLEN-3: the warning uses the D warning color, hides when empty, and adds no border or container", () => {
  const css = read("client-lead.css");
  assert.match(css, /\.sim-warn \{ padding: 0 14px; color: var\(--degraded\); font-size: var\(--t-label\); font-weight: 600; text-wrap: pretty; \}/);
  assert.match(css, /\.sim-warn:empty \{ display: none; \}/);
});
