// AC-LEADFIX-1..5: Charles's notes on the client lead page, Dec 7.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const dir = path.join(__dirname, "..", "next");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
function lead() { const box = {}; vm.runInNewContext(read("client-lead.js"), box); return box.FDELeadWorkspace._test; }

test("AC-LEADFIX-1: the curriculum page's full ask opens the lead page's Requirements tab", () => {
  // draft 3 (Dec 9): the full ask is the top bar's "Read the client ask" button, for the week it is now
  const hub = read("hub.js");
  assert.match(hub, /go\.href = "client-lead\.html#requirements"; go\.textContent = "Read the client ask";/);
  assert.match(read("index.html"), /id="hub-lead-go" href="client-lead\.html#requirements">Read the client ask</, "and without scripts");
  assert.doesNotMatch(hub, /client-delivery\.html/);
  assert.match(read("client-lead.js"), /#requirements and #architecture their tabs/, "the lead page opens that tab from the hash");
});

test("AC-LEADFIX-2: no 'sent a message' pop-up for a message already on screen", () => {
  const t = lead();
  t.state.data = { week: 1 }; t.state.sel = 1; t.state.view = "chat";
  const chat = { channel: "chat", week: 1 }, mail = { channel: "email", week: 1 };
  assert.equal(t.looking(chat, "workspace"), true, "on the chat of that week");
  assert.equal(t.looking(chat, "requirements"), false, "on another tab, the pop-up still shows");
  assert.equal(t.looking(mail, "workspace"), false, "an email while on the chat still pops up");
  t.state.view = "email";
  assert.equal(t.looking(mail, "workspace"), true);
  assert.match(read("client-lead.js"), /if \(first \|\| looking\(m\)\) return;/);
});

test("AC-LEADFIX-3: the pop-up's close button draws its X", () => {
  const css = read("client-lead.css");
  assert.match(read("client-lead.js"), /ico\('<path d="M6 6l8 8M14 6l-8 8" \/>', "cl-x"\)/);
  assert.match(css, /\.cl-x \{[^}]*fill: none;[^}]*stroke: currentColor;/, "a stroked path needs a stroke");
});

test("AC-LEADFIX-4: Requirements dates follow the week shown, and a Monday before 9 AM is still that week", () => {
  const t = lead();
  t.state.data = { week: 1 };
  const monEarly = new Date(2026, 11, 7, 8, 0).getTime(); // Mon Dec 7 2026, 8 AM
  const r1 = t.rhythm(monEarly, 1);
  assert.equal(new Date(r1.ask).getDate(), 7, "Week 1's ask is Mon Dec 7, not Mon Nov 30");
  const due = new Date(r1.due);
  assert.equal(due.getDay(), 5, "delivered on Friday"); assert.equal(due.getDate(), 11, "Fri Dec 11");
  assert.equal(due.getHours() * 60 + due.getMinutes(), 12 * 60, "by noon, the PR to the fork's main (Charles, Dec 10)");
  const fix = new Date(r1.fix), demo = new Date(r1.demo);
  assert.equal(fix.getDate(), 11); assert.equal(fix.getHours() * 60 + fix.getMinutes(), 14 * 60, "Codex fixes by about 2 PM");
  assert.equal(demo.getDay(), 1); assert.equal(demo.getDate(), 14); assert.equal(demo.getHours() * 60 + demo.getMinutes(), 10 * 60 + 30, "client demo Monday at 10:30 AM");
  assert.equal(r1.step, "ask");
  const r2 = t.rhythm(monEarly, 2);
  assert.equal(new Date(r2.ask).getMonth(), 11); assert.equal(new Date(r2.ask).getDate(), 14, "Week 2's ask is Mon Dec 14");
  t.state.data = { week: 2 }; // looking back at Week 1 from Wed Dec 16
  assert.equal(new Date(t.rhythm(new Date(2026, 11, 16, 12).getTime(), 1).ask).getDate(), 7, "Week 1 stays on Dec 7 when viewed later");
});

test("AC-LEADFIX-6: Requirements say delivery is Friday at noon, the PR to the fork's main, with Codex fixes by about 2 PM and a Monday 10:30 AM demo", () => {
  const html = read("client-lead.html");
  assert.doesNotMatch(html, /Next Monday|Deliver by Monday/);
  const dates = html.match(/<ol class="cl-dates">.*?<\/ol>/g);
  assert.equal(dates.length, 10, "every week lists its dates");
  for (const list of dates) assert.match(list, /<li data-step="due"><span class="cl-dates-d num">Friday, noon<\/span><span><b>Open your pull request into <code>main<\/code><\/b>/);
  for (const list of dates) assert.doesNotMatch(list, /<\/b><span>/, "one line for each date");
  assert.match(html, /Deliver by Friday noon<\/h4>/);
  assert.doesNotMatch(html, /Friday night|11:59/);
  assert.match(dates[0], /Friday, about 2 PM<\/span><span><b>Push fixes for what Codex found<\/b>/);
  assert.match(dates[0], /Monday, 10:30 AM<\/span><span><b>Demo it to your client<\/b>/);
});

test("AC-LEADFIX-5: the batch bar stays off the page for everyone", () => {
  assert.match(fs.readFileSync(path.join(__dirname, "..", "assets", "js", "auth.js"), "utf8"), /host\.className = "batch-context batch-context--compact";/);
  assert.match(read("learner.css"), /\.topbar > \.batch-context, \.topbar > \[data-batch-context\] \{ display: none !important; \}/);
  assert.match(read("client-lead.html"), /<link rel="stylesheet" href="learner.css">/);
});

test("AC-REQ-ASK: every week opens on the sponsor's full ask, with its question in bold once", () => {
  const page = read("client-lead.html");
  const weeks = page.match(/<article class="cl-week"[\s\S]*?<\/article>/g);
  assert.equal(weeks.length, 10);
  const box = { window: {} };
  vm.runInNewContext(read("client-delivery-data.js"), box);
  vm.runInNewContext(read("client-lead-data.js"), box);
  const words = (s) => s.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  weeks.forEach((w, i) => {
    const x = box.window.CLIENT_LEAD.weeks[i + 1], cw = box.window.CLIENT[box.window.CLIENT_LEAD.projects[x.e].client].weeks[i + 1];
    const ask = /<blockquote class="cl-ask">([\s\S]*?)<\/blockquote>/.exec(w)[1];
    assert.equal(words(ask), words(cw.ask), "week " + (i + 1) + " shows the whole ask");
    assert.equal(words(/<strong>([\s\S]*?)<\/strong>/.exec(ask)[1]), words(x.askLine));
    assert.equal(words(w).split(words(x.askLine)).length, 2, "the question is printed once");
    assert.match(w, /<h3 id="cl-w\d+-h"><span class="vh">Week \d+: <\/span>The full ask, from the /);
    const told = /popovertarget="(cl-w\d+-told)">What they told you<span>, (\d+) points/.exec(w);
    assert.ok(w.includes('id="' + told[1] + '" popover="manual" role="dialog"'));
    assert.equal(/<ul class="cl-said">([\s\S]*?)<\/ul>/.exec(w)[1].match(/<li>/g).length, +told[2]);
  });
});
